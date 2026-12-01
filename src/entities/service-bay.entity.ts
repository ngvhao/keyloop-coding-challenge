import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Dealership } from './dealership.entity';
import { ServiceType } from './service-type.entity';

@Entity('service_bays')
export class ServiceBay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dealership_id', type: 'uuid' })
  dealershipId: string;

  @ManyToOne(() => Dealership)
  @JoinColumn({ name: 'dealership_id' })
  dealership: Relation<Dealership>;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @ManyToMany(() => ServiceType)
  @JoinTable({
    name: 'bay_service_types',
    joinColumn: { name: 'bay_id' },
    inverseJoinColumn: { name: 'service_type_id' },
  })
  serviceTypes: Relation<ServiceType[]>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
