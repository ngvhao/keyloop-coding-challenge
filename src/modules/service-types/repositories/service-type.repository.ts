import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { ServiceType } from '../entities/service-type.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class ServiceTypeRepository extends BaseRepository<ServiceType> {
  constructor(ds: DataSource) {
    super(ds, ServiceType);
  }

  /**
   * Loads service types in the order of the given ids.
   * @param ids Service type ids in the customer's order.
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns Service types in the same order; ids that do not exist are dropped.
   */
  async findByIdsInOrder(
    ids: string[],
    em?: EntityManager,
  ): Promise<ServiceType[]> {
    const rows = await this.repo(em).findBy({ id: In(ids) });
    return ids.flatMap((id) => rows.filter((r) => r.id === id));
  }
}
