import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Technician } from '../entities/technician.entity';
import { BaseRepository } from './base.repository';

@Injectable()
export class TechnicianRepository extends BaseRepository<Technician> {
  constructor(ds: DataSource) {
    super(ds, Technician);
  }

  findByDealershipWithSkills(dealershipId: string, em?: EntityManager) {
    return this.repo(em).find({
      where: { dealershipId },
      relations: { skills: true },
    });
  }
}
