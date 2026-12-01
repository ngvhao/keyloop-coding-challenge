import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { CLOCK } from '../common/clock';
import { config } from '../common/config';
import { MetricsService } from '../common/metrics';
import { AppException } from '../common/errors';
import { AppointmentRepository } from '../repositories/appointment.repository';
import { AppointmentSegmentRepository } from '../repositories/appointment-segment.repository';
import { CustomerRepository } from '../repositories/customer.repository';
import { DealershipRepository } from '../repositories/dealership.repository';
import { DealershipOpeningHoursRepository } from '../repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from '../repositories/service-bay.repository';
import { ServiceTypeRepository } from '../repositories/service-type.repository';
import { TechnicianRepository } from '../repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from '../repositories/technician-working-hours.repository';
import { VehicleRepository } from '../repositories/vehicle.repository';
import type {
  AppointmentView,
  BookAppointmentCommand,
  BookingOutcome,
  BookingStats,
  BookResult,
  ScheduleContext,
} from '../types/appointment.types';
import type { Clock } from '../types/clock.types';
import type { ErrorCode, PgDriverError } from '../types/error.types';
import type { ScheduleFailure } from '../types/scheduler.types';
import type { LocalDay } from '../types/time.types';
import { toView } from './appointment.view';
import { buildScheduleContext } from './schedule-context.builder';
import { schedule } from './scheduler';
import { dayWindow, localDayOf, parseIsoWithOffset } from './time';

const MAX_ATTEMPTS = 3;
const VEHICLE_OVERLAP = 'appointments_vehicle_no_overlap';
const IDEMPOTENCY_UNIQUE = 'appointments_idempotency_key_key';

const FAILURE_STATUS: Record<ScheduleFailure, number> = {
  DEALERSHIP_CLOSED: HttpStatus.UNPROCESSABLE_ENTITY,
  SERVICE_NOT_OFFERED: HttpStatus.UNPROCESSABLE_ENTITY,
  NO_CAPACITY: HttpStatus.CONFLICT,
};

const OUTCOME_BY_CODE: Partial<Record<ErrorCode, BookingOutcome>> = {
  NO_CAPACITY: 'no_capacity',
  DEALERSHIP_CLOSED: 'closed',
  SERVICE_NOT_OFFERED: 'not_offered',
  VEHICLE_ALREADY_BOOKED: 'vehicle_conflict',
  CONCURRENT_CONFLICT: 'conflict',
};

const notFound = (what: string, id: string) =>
  new AppException(
    'NOT_FOUND',
    HttpStatus.NOT_FOUND,
    `${what} ${id} not found`,
  );

function pgError(e: unknown): PgDriverError | null {
  return e instanceof QueryFailedError
    ? (e.driverError as PgDriverError)
    : null;
}

@Injectable()
export class AppointmentsService {
  private readonly zone = config.appTimezone;
  private readonly log = new Logger(AppointmentsService.name);

  constructor(
    private readonly ds: DataSource,
    private readonly dealerships: DealershipRepository,
    private readonly openingHours: DealershipOpeningHoursRepository,
    private readonly serviceTypes: ServiceTypeRepository,
    private readonly bays: ServiceBayRepository,
    private readonly technicians: TechnicianRepository,
    private readonly workingHours: TechnicianWorkingHoursRepository,
    private readonly customers: CustomerRepository,
    private readonly vehicles: VehicleRepository,
    private readonly appointments: AppointmentRepository,
    private readonly segments: AppointmentSegmentRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly metrics: MetricsService,
  ) {}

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
        outcome = OUTCOME_BY_CODE[e.code] ?? 'rejected';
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
        if (pg?.code === '23505' && pg.constraint === IDEMPOTENCY_UNIQUE) {
          const hit = await this.existing(cmd.idempotencyKey);
          if (hit) return hit;
        }
        if (pg?.code !== '23P01') throw e;
        if (pg.constraint === VEHICLE_OVERLAP) {
          throw new AppException(
            'VEHICLE_ALREADY_BOOKED',
            HttpStatus.CONFLICT,
            'Vehicle already has an overlapping appointment',
          );
        }
        if (attempt >= MAX_ATTEMPTS) {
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

  async getById(id: string): Promise<AppointmentView> {
    const a = await this.appointments.findById(id);
    if (!a) throw notFound('Appointment', id);
    return toView(a, this.zone);
  }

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
      await this.appointments.cancel(em, id, new Date(this.clock.now()));
      return this.appointments.findById(id, em);
    });
    return toView(updated!, this.zone);
  }

  private async existing(key?: string): Promise<BookResult | null> {
    if (!key) return null;
    const a = await this.appointments.findByIdempotencyKey(key);
    return a ? { appointment: toView(a, this.zone), created: false } : null;
  }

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
    const ctx = await this.loadContext(
      em,
      cmd.dealershipId,
      day,
      cmd.serviceTypeIds,
    );
    const result = schedule({ ...ctx, arrivalAt });
    if (!result.ok) {
      throw new AppException(
        result.reason,
        FAILURE_STATUS[result.reason],
        this.failureMessage(result.reason, day.date, result.serviceTypeId),
      );
    }
    const segs = result.segments;
    const appointment = await this.appointments.insertWithSegments(
      em,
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
    );
    return { appointment: toView(appointment, this.zone), created: true };
  }

  /** Rows the scheduler needs for one local day, read on the transaction's connection. */
  private async loadContext(
    em: EntityManager,
    dealershipId: string,
    day: LocalDay,
    serviceTypeIds: string[],
  ): Promise<ScheduleContext> {
    // Sequential: a transaction's EntityManager runs on one connection anyway.
    const openingHours = await this.openingHours.findForDay(
      dealershipId,
      day.isoWeekday,
      em,
    );
    const serviceTypes = await this.serviceTypes.findByIdsInOrder(
      serviceTypeIds,
      em,
    );
    const bays = await this.bays.findByDealershipWithServiceTypes(
      dealershipId,
      em,
    );
    const technicians = await this.technicians.findByDealershipWithSkills(
      dealershipId,
      em,
    );
    const techIds = technicians.map((t) => t.id);
    const shifts = await this.workingHours.findForDay(
      techIds,
      day.isoWeekday,
      em,
    );
    const busySegments = await this.segments.findConfirmedOverlapping(
      bays.map((b) => b.id),
      techIds,
      dayWindow(day.date, this.zone),
      em,
    );
    return buildScheduleContext({
      day,
      openingHours,
      serviceTypes,
      bays,
      technicians,
      shifts,
      busySegments,
      zone: this.zone,
    });
  }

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
