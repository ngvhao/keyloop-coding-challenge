import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import type { AppointmentStatus } from '../types/appointment.types';
import { Appointment } from './appointment.entity';
import { ServiceBay } from './service-bay.entity';
import { ServiceType } from './service-type.entity';
import { Technician } from './technician.entity';

// Named AppointmentSegment to avoid clashing with AppointmentsService.
@Entity('appointment_services')
export class AppointmentSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'appointment_id', type: 'uuid' })
  appointmentId: string;

  @ManyToOne(() => Appointment, (a) => a.segments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'appointment_id' })
  appointment: Relation<Appointment>;

  @Column({ type: 'smallint' })
  sequence: number;

  @Column({ name: 'service_type_id', type: 'uuid' })
  serviceTypeId: string;

  @ManyToOne(() => ServiceType)
  @JoinColumn({ name: 'service_type_id' })
  serviceType: Relation<ServiceType>;

  @Column({ name: 'bay_id', type: 'uuid' })
  bayId: string;

  @ManyToOne(() => ServiceBay)
  @JoinColumn({ name: 'bay_id' })
  bay: Relation<ServiceBay>;

  @Column({ name: 'technician_id', type: 'uuid' })
  technicianId: string;

  @ManyToOne(() => Technician)
  @JoinColumn({ name: 'technician_id' })
  technician: Relation<Technician>;

  @Column({ name: 'start_at', type: 'timestamptz' })
  startAt: Date;

  @Column({ name: 'end_at', type: 'timestamptz' })
  endAt: Date;

  @Column({ name: 'duration_minutes', type: 'int' })
  durationMinutes: number;

  @Column({ type: 'varchar' })
  status: AppointmentStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
