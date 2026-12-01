import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ServiceBay } from '../entities/service-bay.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class ServiceBayRepository extends BaseRepository<ServiceBay> {
  constructor(ds: DataSource) {
    super(ds, ServiceBay);
  }

  findByDealershipWithServiceTypes(dealershipId: string, em?: EntityManager) {
    return this.repo(em).find({
      where: { dealershipId },
      relations: { serviceTypes: true },
    });
  }
}
