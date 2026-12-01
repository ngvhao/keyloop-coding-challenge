import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Dealership } from '../entities/dealership.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class DealershipRepository extends BaseRepository<Dealership> {
  constructor(ds: DataSource) {
    super(ds, Dealership);
  }

  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }

  /** Serialises bookings per dealership until the transaction ends. */
  async lockForBooking(id: string, em: EntityManager): Promise<void> {
    // Raw SQL: TypeORM has no API for Postgres advisory locks.
    await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [id]);
  }
}
