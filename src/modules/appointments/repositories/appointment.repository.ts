import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Appointment } from '../entities/appointment.entity';
import type { AppointmentHeader } from '../../../shared/types/appointment.types';
import type { Window } from '../../../shared/types/time.types';
import { BaseRepository } from '../../../common/base/base.repository';

@Injectable()
export class AppointmentRepository extends BaseRepository<Appointment> {
  constructor(ds: DataSource) {
    super(ds, Appointment);
  }

  /**
   * Finds one appointment with its segments.
   * @param id Appointment id (UUID).
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns The appointment with `segments` loaded, or `null` when not found.
   */
  findById(id: string, em?: EntityManager) {
    return this.repo(em).findOne({
      where: { id },
      relations: { segments: true },
    });
  }

  /**
   * Finds the appointment created with an idempotency key.
   * @param key Idempotency key sent by the client.
   * @param em Optional entity manager; pass the transaction manager to run inside a transaction.
   * @returns The appointment with `segments` loaded, or `null` when the key was never used.
   */
  findByIdempotencyKey(key: string, em?: EntityManager) {
    return this.repo(em).findOne({
      where: { idempotencyKey: key },
      relations: { segments: true },
    });
  }

  /**
   * Lists a dealership's appointments (any status) whose arrival is inside a time window.
   * @param dealershipId Dealership id (UUID).
   * @param window Half-open window `[start, end)` in epoch milliseconds, usually one local day.
   * @returns Appointments with `segments` loaded, ordered by arrival time then id.
   */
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

  /**
   * Inserts the appointment header only; segments are inserted by `AppointmentSegmentRepository.insertMany`.
   * @param header Header columns (dealership, customer, vehicle, status, arrival, estimated completion, idempotency key, notes).
   * @param em Transaction entity manager (required: this write must be part of the booking/cancel transaction).
   * @returns The saved appointment with its generated id and timestamps.
   * @throws QueryFailedError 23P01 when the vehicle already has an overlapping confirmed appointment; 23505 when the idempotency key is already used.
   */
  insert(header: AppointmentHeader, em: EntityManager): Promise<Appointment> {
    const repo = this.repo(em);
    return repo.save(repo.create(header));
  }

  /**
   * Marks the appointment header as `CANCELLED`; segments are cancelled by `AppointmentSegmentRepository.cancelByAppointment`.
   * @param id Appointment id (UUID).
   * @param at Cancellation time stored in `cancelled_at`.
   * @param em Transaction entity manager (required: this write must be part of the booking/cancel transaction).
   * @returns Nothing.
   */
  async cancel(id: string, at: Date, em: EntityManager): Promise<void> {
    await this.repo(em).update(
      { id },
      { status: 'CANCELLED', cancelledAt: at },
    );
  }
}
