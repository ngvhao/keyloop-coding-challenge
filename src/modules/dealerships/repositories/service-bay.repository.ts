import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ServiceBay } from '../entities/service-bay.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class ServiceBayRepository extends BaseRepository<ServiceBay> {
  constructor(ds: DataSource) {
    super(ds, ServiceBay);
  }

  /**
   * Lists all bays of a dealership (active and inactive) with the service types each bay can perform.
   * @param dealershipId Dealership id (UUID).
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns Bays with `serviceTypes` loaded.
   */
  findByDealershipWithServiceTypes(dealershipId: string, em?: EntityManager) {
    return this.repo(em).find({
      where: { dealershipId },
      relations: { serviceTypes: true },
    });
  }
}
