import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { TechnicianWorkingHours } from '../entities/technician-working-hours.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class TechnicianWorkingHoursRepository extends BaseRepository<TechnicianWorkingHours> {
  constructor(ds: DataSource) {
    super(ds, TechnicianWorkingHours);
  }

  /**
   * Loads the working hours of several technicians for one weekday.
   * @param technicianIds Technician ids; may be empty.
   * @param isoWeekday ISO weekday, 1 = Monday … 7 = Sunday.
   * @param em Optional transaction entity manager.
   * @returns Shifts of technicians who work that day.
   */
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
