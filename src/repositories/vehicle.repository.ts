import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Vehicle } from '../entities/vehicle.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class VehicleRepository extends BaseRepository<Vehicle> {
  constructor(ds: DataSource) {
    super(ds, Vehicle);
  }

  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOneBy({ id });
  }
}
