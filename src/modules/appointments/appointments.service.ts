import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { CLOCK } from '../../common/clock';
import { config } from '../../common/config';
import { MetricsService } from '../metrics/metrics.service';
import { AppException } from '../../common/errors';
import {
  BOOKING_OUTCOME_BY_CODE,
  MAX_BOOKING_ATTEMPTS,
  SCHEDULE_FAILURE_STATUS,
} from '../../shared/constants/booking.constants';
import {
  DB_CONSTRAINT,
  PG_ERROR,
} from '../../shared/constants/database.constants';
import { AppointmentRepository } from './repositories/appointment.repository';
import { AppointmentSegmentRepository } from './repositories/appointment-segment.repository';
import { CustomerRepository } from '../customers/repositories/customer.repository';
import { DealershipRepository } from '../dealerships/repositories/dealership.repository';
import { ServiceTypeRepository } from '../service-types/repositories/service-type.repository';
import { VehicleRepository } from '../customers/repositories/vehicle.repository';
import type {
  AppointmentView,
  BookAppointmentCommand,
  BookingOutcome,
  BookingStats,
  BookResult,
} from '../../shared/types/appointment.types';
import type { Clock } from '../../shared/types/clock.types';
import type { PgDriverError } from '../../shared/types/error.types';
import type { ScheduleFailure } from '../../shared/types/scheduler.types';
import { toView } from './appointment.view';
import { ScheduleContextService } from './schedule-context.service';
import { schedule } from '../scheduling/scheduler';
import {
  dayWindow,
  localDayOf,
  parseIsoWithOffset,
} from '../../shared/utils/time';

/**
 * Builds the standard 404 error for a missing record.
 * @param what Human-readable record type, e.g. `'Vehicle'`.
 * @param id Id that was looked up.
 * @returns `AppException` with code `NOT_FOUND` and HTTP 404.
 */
const notFound = (what: string, id: string) =>
  new AppException(
    'NOT_FOUND',
    HttpStatus.NOT_FOUND,
    `${what} ${id} not found`,
  );

/**
 * Extracts the PostgreSQL driver error (SQLSTATE `code`, `constraint`) from a TypeORM error.
 * @param e Any thrown value.
 * @returns The driver error when `e` is a `QueryFailedError`, otherwise `null`.
 */
function pgError(e: unknown): PgDriverError | null {
  return e instanceof QueryFailedError
    ? (e.driverError as PgDriverError)
    : null;
}

/** Books, reads and cancels appointments. Owns the booking transaction, retry and idempotency rules. */
@Injectable()
export class AppointmentsService {
  private readonly zone = config.appTimezone;
  private readonly log = new Logger(AppointmentsService.name);

  constructor(
    private readonly ds: DataSource,
    private readonly dealerships: DealershipRepository,
    private readonly serviceTypes: ServiceTypeRepository,
    private readonly customers: CustomerRepository,
    private readonly vehicles: VehicleRepository,
    private readonly appointments: AppointmentRepository,
    private readonly segments: AppointmentSegmentRepository,
    private readonly scheduleContext: ScheduleContextService,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly metrics: MetricsService,
  ) {}

  /**
   * Books an appointment: validates the request, assigns a bay and a qualified technician to every
   * service and stores the confirmed appointment. Records the `booking_requests_total{outcome}` and
   * `booking_duration_seconds` metrics and logs one outcome line (ids and counts only, never the body).
   * @param cmd Dealership, customer, vehicle, ordered service type ids, arrival time (ISO 8601 with
   *   offset), optional notes and optional idempotency key.
   * @returns The appointment view and `created: true` for a new booking, or the existing appointment
   *   and `created: false` when the idempotency key was already used.
   * @throws AppException `VALIDATION_ERROR` (400), `NOT_FOUND` (404), `ARRIVAL_IN_PAST`,
   *   `VEHICLE_NOT_OWNED`, `DEALERSHIP_CLOSED`, `SERVICE_NOT_OFFERED` (422), `NO_CAPACITY`,
   *   `VEHICLE_ALREADY_BOOKED`, `CONCURRENT_CONFLICT` (409).
   */
  async book(cmd: BookAppointmentCommand): Promise<BookResult> {
    const stop = this.metrics.bookingDuration.startTimer();
    const stats: BookingStats = { retries: 0 };
    let outcome: BookingOutcome | undefined;
    let errorCode: string | undefined;
    let result: BookResult | undefined;
    try {
      result = await this.bookWithRetry(cmd, stats);
      outcome = result.created ? 'confirmed' : 'idempotent_replay';
      return result;
    } catch (e) {
      if (e instanceof AppException) {
        errorCode = e.code;
        outcome = BOOKING_OUTCOME_BY_CODE[e.code] ?? 'rejected';
      } else {
        outcome = 'error';
      }
      throw e;
    } finally {
      stop();
      if (outcome) this.metrics.bookingRequests.inc({ outcome });
      // Never log the request body: only ids and counts.
      this.log.log({
        msg: 'booking outcome',
        dealershipId: cmd.dealershipId,
        appointmentId: result?.appointment.id,
        segmentCount: result?.appointment.services.length,
        retries: stats.retries,
        outcome,
        errorCode,
      });
    }
  }

  /**
   * Runs the checks that need no lock, then the booking transaction. A bay/technician `EXCLUDE`
   * violation (another request took the slot) re-runs the whole transaction, up to
   * `MAX_BOOKING_ATTEMPTS` in total; a vehicle overlap is not retried.
   * @param cmd The booking command.
   * @param stats Mutable counters; `retries` is incremented on every retry.
   * @returns Same as {@link AppointmentsService.book}.
   * @throws AppException as listed on {@link AppointmentsService.book}; unexpected database errors are rethrown.
   */
  private async bookWithRetry(
    cmd: BookAppointmentCommand,
    stats: BookingStats,
  ): Promise<BookResult> {
    const arrivalAt = parseIsoWithOffset(cmd.arrivalAt);
    if (arrivalAt === null) {
      throw new AppException(
        'VALIDATION_ERROR',
        HttpStatus.BAD_REQUEST,
        'arrivalAt must be an ISO 8601 timestamp with offset',
      );
    }
    const existing = await this.existing(cmd.idempotencyKey);
    if (existing) return existing;
    if (arrivalAt <= this.clock.now()) {
      throw new AppException(
        'ARRIVAL_IN_PAST',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'arrivalAt must be in the future',
      );
    }
    await this.checkRefs(cmd);

    for (let attempt = 1; ; attempt++) {
      try {
        return await this.ds.transaction((em) =>
          this.bookOnce(em, cmd, arrivalAt),
        );
      } catch (e) {
        const pg = pgError(e);
        if (
          pg?.code === PG_ERROR.UNIQUE_VIOLATION &&
          pg.constraint === DB_CONSTRAINT.IDEMPOTENCY_KEY_UNIQUE
        ) {
          const hit = await this.existing(cmd.idempotencyKey);
          if (hit) return hit;
        }
        if (pg?.code !== PG_ERROR.EXCLUSION_VIOLATION) throw e;
        if (pg.constraint === DB_CONSTRAINT.VEHICLE_NO_OVERLAP) {
          throw new AppException(
            'VEHICLE_ALREADY_BOOKED',
            HttpStatus.CONFLICT,
            'Vehicle already has an overlapping appointment',
          );
        }
        if (attempt >= MAX_BOOKING_ATTEMPTS) {
          throw new AppException(
            'CONCURRENT_CONFLICT',
            HttpStatus.CONFLICT,
            'Resources were taken concurrently; please retry',
          );
        }
        stats.retries++;
        this.metrics.bookingRetries.inc();
      }
    }
  }

  /**
   * Returns one appointment with its service segments.
   * @param id Appointment id (UUID).
   * @returns The appointment view, timestamps in `APP_TIMEZONE`.
   * @throws AppException `NOT_FOUND` (404) when no appointment has this id.
   */
  async getById(id: string): Promise<AppointmentView> {
    const a = await this.appointments.findById(id);
    if (!a) throw notFound('Appointment', id);
    return toView(a, this.zone);
  }

  /**
   * Lists a dealership's appointments (confirmed and cancelled) whose arrival falls on one local day.
   * @param dealershipId Dealership id (UUID).
   * @param date Local date `YYYY-MM-DD` in `APP_TIMEZONE`.
   * @returns Appointment views ordered by arrival time; empty when there are none.
   */
  async listForDay(
    dealershipId: string,
    date: string,
  ): Promise<AppointmentView[]> {
    const rows = await this.appointments.listForDay(
      dealershipId,
      dayWindow(date, this.zone),
    );
    return rows.map((a) => toView(a, this.zone));
  }

  /**
   * Cancels an appointment and all its segments in one transaction, which frees the bays and
   * technicians. Cancelling an already cancelled appointment changes nothing.
   * @param id Appointment id (UUID).
   * @returns The appointment view with status `CANCELLED`.
   * @throws AppException `NOT_FOUND` (404); `APPOINTMENT_STARTED` (422) when the arrival time has passed.
   */
  async cancel(id: string): Promise<AppointmentView> {
    const a = await this.appointments.findById(id);
    if (!a) throw notFound('Appointment', id);
    if (a.status === 'CANCELLED') return toView(a, this.zone);
    if (a.arrivalAt.getTime() <= this.clock.now()) {
      throw new AppException(
        'APPOINTMENT_STARTED',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Appointment arrival time has passed; it can no longer be cancelled',
      );
    }
    const updated = await this.ds.transaction(async (em) => {
      await this.appointments.cancel(id, new Date(this.clock.now()), em);
      await this.segments.cancelByAppointment(id, em);
      return this.appointments.findById(id, em);
    });
    return toView(updated!, this.zone);
  }

  /**
   * Looks up an earlier booking made with the same idempotency key.
   * @param key Idempotency key; empty or missing means "no key".
   * @returns The earlier appointment with `created: false`, or `null` when there is none.
   */
  private async existing(key?: string): Promise<BookResult | null> {
    if (!key) return null;
    const a = await this.appointments.findByIdempotencyKey(key);
    return a ? { appointment: toView(a, this.zone), created: false } : null;
  }

  /**
   * Validates the records a booking refers to, before any lock is taken.
   * @param cmd The booking command.
   * @returns Nothing when every reference is valid.
   * @throws AppException `NOT_FOUND` (404) for a missing dealership, customer, vehicle or service type;
   *   `SERVICE_NOT_OFFERED` (422) for an inactive service type; `VEHICLE_NOT_OWNED` (422) when the
   *   vehicle belongs to another customer.
   */
  private async checkRefs(cmd: BookAppointmentCommand): Promise<void> {
    const [dealership, customer, vehicle, serviceTypes] = await Promise.all([
      this.dealerships.findById(cmd.dealershipId),
      this.customers.findById(cmd.customerId),
      this.vehicles.findById(cmd.vehicleId),
      this.serviceTypes.findByIdsInOrder(cmd.serviceTypeIds),
    ]);
    if (!dealership) throw notFound('Dealership', cmd.dealershipId);
    if (!customer) throw notFound('Customer', cmd.customerId);
    if (!vehicle) throw notFound('Vehicle', cmd.vehicleId);
    const missing = cmd.serviceTypeIds.find(
      (id) => !serviceTypes.some((s) => s.id === id),
    );
    if (missing) throw notFound('Service type', missing);
    const inactive = serviceTypes.find((s) => !s.isActive);
    if (inactive) {
      throw new AppException(
        'SERVICE_NOT_OFFERED',
        HttpStatus.UNPROCESSABLE_ENTITY,
        `Service type ${inactive.id} is not offered`,
      );
    }
    if (vehicle.customerId !== cmd.customerId) {
      throw new AppException(
        'VEHICLE_NOT_OWNED',
        HttpStatus.UNPROCESSABLE_ENTITY,
        'Vehicle does not belong to the customer',
      );
    }
  }

  /**
   * One booking attempt inside a transaction: takes the dealership advisory lock, re-checks the
   * idempotency key, loads the day's resources and busy times, runs the scheduler and inserts the
   * appointment with its segments.
   * @param em Transaction entity manager; every read and write uses it.
   * @param cmd The booking command.
   * @param arrivalAt Arrival time in epoch milliseconds.
   * @returns The new appointment (`created: true`), or the one already stored under the same
   *   idempotency key (`created: false`).
   * @throws AppException `DEALERSHIP_CLOSED`, `SERVICE_NOT_OFFERED` (422) or `NO_CAPACITY` (409) from
   *   the scheduler; a `QueryFailedError` (23P01) when an `EXCLUDE` constraint rejects the insert.
   */
  private async bookOnce(
    em: EntityManager,
    cmd: BookAppointmentCommand,
    arrivalAt: number,
  ): Promise<BookResult> {
    await this.dealerships.lockForBooking(cmd.dealershipId, em);
    // Re-check under the lock: a concurrent request with the same key may have just committed.
    if (cmd.idempotencyKey) {
      const a = await this.appointments.findByIdempotencyKey(
        cmd.idempotencyKey,
        em,
      );
      if (a) return { appointment: toView(a, this.zone), created: false };
    }
    const day = localDayOf(arrivalAt, this.zone);
    const ctx = await this.scheduleContext.load(
      em,
      cmd.dealershipId,
      day,
      cmd.serviceTypeIds,
    );
    const result = schedule({ ...ctx, arrivalAt });
    if (!result.ok) {
      throw new AppException(
        result.reason,
        SCHEDULE_FAILURE_STATUS[result.reason],
        this.failureMessage(result.reason, day.date, result.serviceTypeId),
      );
    }
    const segs = result.segments;
    const appointment = await this.appointments.insert(
      {
        dealershipId: cmd.dealershipId,
        customerId: cmd.customerId,
        vehicleId: cmd.vehicleId,
        status: 'CONFIRMED',
        arrivalAt: new Date(arrivalAt),
        estimatedCompletionAt: new Date(segs[segs.length - 1].end),
        idempotencyKey: cmd.idempotencyKey || null,
        notes: cmd.notes ?? null,
      },
      em,
    );
    appointment.segments = await this.segments.insertMany(
      appointment.id,
      segs.map((s) => ({
        sequence: s.sequence,
        serviceTypeId: s.serviceTypeId,
        bayId: s.bayId,
        technicianId: s.technicianId,
        startAt: new Date(s.start),
        endAt: new Date(s.end),
        durationMinutes: s.durationMinutes,
        status: 'CONFIRMED',
      })),
      em,
    );
    return { appointment: toView(appointment, this.zone), created: true };
  }

  /**
   * Turns a scheduler failure into the error message returned to the client.
   * @param reason Scheduler failure reason.
   * @param date Local arrival date `YYYY-MM-DD`.
   * @param serviceTypeId Service type that could not be placed, when known.
   * @returns A human-readable message.
   */
  private failureMessage(
    reason: ScheduleFailure,
    date: string,
    serviceTypeId?: string,
  ): string {
    switch (reason) {
      case 'DEALERSHIP_CLOSED':
        return `Dealership is closed at the requested arrival time on ${date}`;
      case 'SERVICE_NOT_OFFERED':
        return `Service type ${serviceTypeId} is not offered at this dealership`;
      case 'NO_CAPACITY':
        return `Cannot fit all services before closing time on ${date}`;
    }
  }
}
