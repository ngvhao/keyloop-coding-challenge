import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Appointment } from '../entities/appointment.entity';
import { AppointmentSegment } from '../entities/appointment-segment.entity';
import type { AppointmentHeader, SegmentRow } from '../types/appointment.types';
import type { Window } from '../types/time.types';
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

  async insertWithSegments(
    em: EntityManager,
    header: AppointmentHeader,
    segments: SegmentRow[],
  ): Promise<Appointment> {
    const appointments = this.repo(em);
    const segmentRepo = em.getRepository(AppointmentSegment);
    const appointment = await appointments.save(appointments.create(header));
    appointment.segments = await segmentRepo.save(
      segments.map((s) =>
        segmentRepo.create({ ...s, appointmentId: appointment.id }),
      ),
    );
    return appointment;
  }

  /** Cancels the header and all its segments. */
  async cancel(em: EntityManager, id: string, at: Date): Promise<void> {
    await this.repo(em).update(
      { id },
      { status: 'CANCELLED', cancelledAt: at },
    );
    await em
      .getRepository(AppointmentSegment)
      .update({ appointmentId: id }, { status: 'CANCELLED' });
  }
}
