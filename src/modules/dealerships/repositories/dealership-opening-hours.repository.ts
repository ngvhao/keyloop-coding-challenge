import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { DealershipOpeningHours } from '../entities/dealership-opening-hours.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class DealershipOpeningHoursRepository extends BaseRepository<DealershipOpeningHours> {
  constructor(ds: DataSource) {
    super(ds, DealershipOpeningHours);
  }

  /**
   * Finds a dealership's opening hours for one weekday.
   * @param dealershipId Dealership id (UUID).
   * @param isoWeekday ISO weekday, 1 = Monday … 7 = Sunday.
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns Opening hours (local `open_time` / `close_time`), or `null` when the dealership is closed that day.
   */
  findForDay(dealershipId: string, isoWeekday: number, em?: EntityManager) {
    return this.repo(em).findOneBy({ dealershipId, dayOfWeek: isoWeekday });
  }
}
