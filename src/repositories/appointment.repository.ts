import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Appointment } from '../entities/appointment.entity';
import type { AppointmentHeader } from '../shared/types/appointment.types';
import type { Window } from '../shared/types/time.types';
import { BaseRepository } from './base.repository';

@Injectable()
export class AppointmentRepository extends BaseRepository<Appointment> {
  constructor(ds: DataSource) {
    super(ds, Appointment);
  }

  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOne({
      where: { id },
      relations: { segments: true },
    });
  }

  findByIdempotencyKey(key: string, em?: EntityManager) {
    return this.repo(em).findOne({
      where: { idempotencyKey: key },
      relations: { segments: true },
    });
  }

  listForDay(dealershipId: string, window: Window) {
    return this.repo()
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.segments', 's')
      .where('a.dealership_id = :dealershipId', { dealershipId })
      .andWhere('a.arrival_at >= :start AND a.arrival_at < :end', {
        start: new Date(window.start),
        end: new Date(window.end),
      })
      .orderBy('a.arrival_at', 'ASC')
      .addOrderBy('a.id', 'ASC')
      .getMany();
  }

  /** Inserts the header only; segments go through AppointmentSegmentRepository. */
  insert(header: AppointmentHeader, em: EntityManager): Promise<Appointment> {
    const repo = this.repo(em);
    return repo.save(repo.create(header));
  }

  /** Cancels the header only; segments go through AppointmentSegmentRepository. */
  async cancel(id: string, at: Date, em: EntityManager): Promise<void> {
    await this.repo(em).update(
      { id },
      { status: 'CANCELLED', cancelledAt: at },
    );
  }
}
