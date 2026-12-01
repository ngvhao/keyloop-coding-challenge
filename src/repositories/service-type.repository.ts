import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { ServiceType } from '../entities/service-type.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class ServiceTypeRepository extends BaseRepository<ServiceType> {
  constructor(ds: DataSource) {
    super(ds, ServiceType);
  }

  /** Rows in request order; ids that do not exist are dropped. */
  async findByIdsInOrder(
    ids: string[],
    em?: EntityManager,
  ): Promise<ServiceType[]> {
    const rows = await this.repo(em).findBy({ id: In(ids) });
    return ids.flatMap((id) => rows.filter((r) => r.id === id));
  }
}
