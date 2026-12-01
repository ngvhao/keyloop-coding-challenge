import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { DealershipOpeningHours } from '../entities/dealership-opening-hours.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class DealershipOpeningHoursRepository extends BaseRepository<DealershipOpeningHours> {
  constructor(ds: DataSource) {
    super(ds, DealershipOpeningHours);
  }

  findForDay(dealershipId: string, isoWeekday: number, em?: EntityManager) {
    return this.repo(em).findOneBy({ dealershipId, dayOfWeek: isoWeekday });
  }
}
