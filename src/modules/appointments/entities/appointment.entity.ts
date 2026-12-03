import { Column, Entity, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { AppBaseEntity } from '../../../common/base/base.entity';
import type { Relation } from 'typeorm';
import type { AppointmentStatus } from '../../../shared/types/appointment.types';
import { AppointmentSegment } from './appointment-segment.entity';
import { Customer } from '../../customers/entities/customer.entity';
import { Dealership } from '../../dealerships/entities/dealership.entity';
import { Vehicle } from '../../customers/entities/vehicle.entity';

@Entity('appointments')
export class Appointment extends AppBaseEntity {
  @Column({ name: 'dealership_id', type: 'uuid' })
  dealershipId: string;

  @ManyToOne(() => Dealership)
  @JoinColumn({ name: 'dealership_id' })
  dealership: Relation<Dealership>;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @ManyToOne(() => Customer)
  @JoinColumn({ name: 'customer_id' })
  customer: Relation<Customer>;

  @Column({ name: 'vehicle_id', type: 'uuid' })
  vehicleId: string;

  @ManyToOne(() => Vehicle)
  @JoinColumn({ name: 'vehicle_id' })
  vehicle: Relation<Vehicle>;

  @Column({ type: 'varchar' })
  status: AppointmentStatus;

  @Column({ name: 'arrival_at', type: 'timestamptz' })
  arrivalAt: Date;

  @Column({ name: 'estimated_completion_at', type: 'timestamptz' })
  estimatedCompletionAt: Date;

  @Column({
    name: 'idempotency_key',
    type: 'varchar',
    unique: true,
    nullable: true,
  })
  idempotencyKey: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @OneToMany(() => AppointmentSegment, (s) => s.appointment)
  segments: Relation<AppointmentSegment[]>;
}
