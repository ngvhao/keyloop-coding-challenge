import { Injectable } from '@nestjs/common';
import { Brackets, DataSource, EntityManager } from 'typeorm';
import { AppointmentSegment } from '../entities/appointment-segment.entity';
import type { SegmentRow } from '../../../shared/types/appointment.types';
import type { Window } from '../../../shared/types/time.types';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class AppointmentSegmentRepository extends BaseRepository<AppointmentSegment> {
  constructor(ds: DataSource) {
    super(ds, AppointmentSegment);
  }

  /**
   * Finds confirmed segments that overlap a time window and use any of the given bays or technicians (the busy times the scheduler must avoid).
   * @param bayIds Bay ids to check; may be empty.
   * @param technicianIds Technician ids to check; may be empty.
   * @param window Half-open window `[start, end)` in epoch milliseconds.
   * @param em Transaction entity manager (required: the read must run after the dealership lock, in the same transaction).
   * @returns Matching segments; empty when both id lists are empty.
   */
  async findConfirmedOverlapping(
    bayIds: string[],
    technicianIds: string[],
    window: Window,
    em: EntityManager,
  ): Promise<AppointmentSegment[]> {
    // `IN ()` is invalid SQL, so an empty list drops its clause.
    if (!bayIds.length && !technicianIds.length) return [];
    return this.repo(em)
      .createQueryBuilder('s')
      .where('s.status = :status', { status: 'CONFIRMED' })
      .andWhere('s.start_at < :end AND s.end_at > :start', {
        start: new Date(window.start),
        end: new Date(window.end),
      })
      .andWhere(
        new Brackets((qb) => {
          if (bayIds.length) qb.orWhere('s.bay_id IN (:...bayIds)', { bayIds });
          if (technicianIds.length)
            qb.orWhere('s.technician_id IN (:...technicianIds)', {
              technicianIds,
            });
        }),
      )
      .getMany();
  }

  /**
   * Inserts the segments of one appointment.
   * @param appointmentId Id of the appointment header the segments belong to.
   * @param segments Segment columns (sequence, service type, bay, technician, start, end, duration, status).
   * @param em Transaction entity manager (required: this write must be part of the booking/cancel transaction).
   * @returns The saved segments with their generated ids.
   * @throws QueryFailedError 23P01 when a bay or technician is already booked for an overlapping time.
   */
  insertMany(
    appointmentId: string,
    segments: SegmentRow[],
    em: EntityManager,
  ): Promise<AppointmentSegment[]> {
    const repo = this.repo(em);
    return repo.save(segments.map((s) => repo.create({ ...s, appointmentId })));
  }

  /**
   * Marks every segment of an appointment as `CANCELLED`, which frees its bays and technicians.
   * @param appointmentId Appointment id (UUID).
   * @param em Transaction entity manager (required: this write must be part of the booking/cancel transaction).
   * @returns Nothing.
   */
  async cancelByAppointment(
    appointmentId: string,
    em: EntityManager,
  ): Promise<void> {
    await this.repo(em).update({ appointmentId }, { status: 'CANCELLED' });
  }
}
