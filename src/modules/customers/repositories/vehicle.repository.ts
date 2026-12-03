import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Vehicle } from '../entities/vehicle.entity';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class VehicleRepository extends BaseRepository<Vehicle> {
  constructor(ds: DataSource) {
    super(ds, Vehicle);
  }

  /**
   * Finds one vehicle.
   * @param id Vehicle id (UUID).
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns The vehicle (with `customerId`), or `null` when not found.
   */
  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }
}
