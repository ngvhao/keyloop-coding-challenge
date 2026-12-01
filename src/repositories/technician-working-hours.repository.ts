import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { TechnicianWorkingHours } from '../entities/technician-working-hours.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class TechnicianWorkingHoursRepository extends BaseRepository<TechnicianWorkingHours> {
  constructor(ds: DataSource) {
    super(ds, TechnicianWorkingHours);
  }

  async findForDay(
    technicianIds: string[],
    isoWeekday: number,
    em?: EntityManager,
  ): Promise<TechnicianWorkingHours[]> {
    if (!technicianIds.length) return [];
    return this.repo(em).findBy({
      technicianId: In(technicianIds),
      dayOfWeek: isoWeekday,
    });
  }
}
