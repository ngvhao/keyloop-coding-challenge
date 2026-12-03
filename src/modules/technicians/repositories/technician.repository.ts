import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Technician } from '../entities/technician.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class TechnicianRepository extends BaseRepository<Technician> {
  constructor(ds: DataSource) {
    super(ds, Technician);
  }

  /**
   * Lists all technicians of a dealership (active and inactive) with their skills.
   * @param dealershipId Dealership id (UUID).
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns Technicians with `skills` loaded.
   */
  findByDealershipWithSkills(dealershipId: string, em?: EntityManager) {
    return this.repo(em).find({
      where: { dealershipId },
      relations: { skills: true },
    });
  }
}
