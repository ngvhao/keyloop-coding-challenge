import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Dealership } from '../entities/dealership.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class DealershipRepository extends BaseRepository<Dealership> {
  constructor(ds: DataSource) {
    super(ds, Dealership);
  }

  /**
   * Finds one dealership.
   * @param id Dealership id (UUID).
   * @param em Optional transaction entity manager.
   * @returns The dealership, or `null` when not found.
   */
  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }

  /**
   * Takes a transaction-level advisory lock so bookings per dealership run one at a time.
   * @param id Dealership id (UUID).
   * @param em Transaction entity manager; the lock lasts until it ends.
   * @returns Nothing; resolves once the lock is held.
   */
  async lockForBooking(id: string, em: EntityManager): Promise<void> {
    // Raw SQL: TypeORM has no API for Postgres advisory locks.
    await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [id]);
  }
}
