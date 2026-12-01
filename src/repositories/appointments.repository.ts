import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Appointment } from '../entities/appointment.entity';
import { AppointmentSegment } from '../entities/appointment-segment.entity';
import { Window } from '../services/time';

export type AppointmentHeader = Pick<
  Appointment,
  | 'dealershipId'
  | 'customerId'
  | 'vehicleId'
  | 'status'
  | 'arrivalAt'
  | 'estimatedCompletionAt'
  | 'idempotencyKey'
  | 'notes'
>;
export type SegmentRow = Pick<
  AppointmentSegment,
  | 'sequence'
  | 'serviceTypeId'
  | 'bayId'
  | 'technicianId'
  | 'startAt'
  | 'endAt'
  | 'durationMinutes'
  | 'status'
>;

@Injectable()
export class AppointmentsRepository {
  constructor(private readonly ds: DataSource) {}

  findById(id: string, em: EntityManager = this.ds.manager) {
    return em.findOne(Appointment, {
      where: { id },
      relations: { segments: true },
    });
  }

  findByIdempotencyKey(key: string, em: EntityManager = this.ds.manager) {
    return em.findOne(Appointment, {
      where: { idempotencyKey: key },
      relations: { segments: true },
    });
  }

  listForDay(dealershipId: string, window: Window) {
    return this.ds.manager
      .createQueryBuilder(Appointment, 'a')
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

  async insert(
    em: EntityManager,
    header: AppointmentHeader,
    segments: SegmentRow[],
  ): Promise<Appointment> {
    const appointment = await em.save(em.create(Appointment, header));
    appointment.segments = await em.save(
      segments.map((s) =>
        em.create(AppointmentSegment, { ...s, appointmentId: appointment.id }),
      ),
    );
    return appointment;
  }

  async setStatusCancelled(em: EntityManager, id: string, at: Date) {
    await em.update(
      Appointment,
      { id },
      { status: 'CANCELLED', cancelledAt: at },
    );
    await em.update(
      AppointmentSegment,
      { appointmentId: id },
      { status: 'CANCELLED' },
    );
  }
}
