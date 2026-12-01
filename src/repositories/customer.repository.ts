import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Customer } from '../entities/customer.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class CustomerRepository extends BaseRepository<Customer> {
  constructor(ds: DataSource) {
    super(ds, Customer);
  }

  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }
}
