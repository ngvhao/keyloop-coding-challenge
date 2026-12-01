import { Injectable } from '@nestjs/common';
import { Brackets, DataSource, EntityManager } from 'typeorm';
import { AppointmentSegment } from '../entities/appointment-segment.entity';
import type { Window } from '../types/time.types';
import { BaseRepository } from './base.repository';

@Injectable()
export class AppointmentSegmentRepository extends BaseRepository<AppointmentSegment> {
  constructor(ds: DataSource) {
    super(ds, AppointmentSegment);
  }

  /** Confirmed segments overlapping `[start, end)` that use any of the bays or technicians. */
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
}
