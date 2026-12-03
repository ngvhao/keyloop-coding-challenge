import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Customer } from '../entities/customer.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class CustomerRepository extends BaseRepository<Customer> {
  constructor(ds: DataSource) {
    super(ds, Customer);
  }

  /**
   * Finds one customer.
   * @param id Customer id (UUID).
   * @param em Optional transaction entity manager.
   * @returns The customer, or `null` when not found.
   */
  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }
}
