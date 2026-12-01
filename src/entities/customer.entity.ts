import { Column, Entity } from 'typeorm';
import { AppBaseEntity } from './base.entity';

@Entity('customers')
export class Customer extends AppBaseEntity {
  @Column({ name: 'full_name', type: 'varchar' })
  fullName: string;

  @Column({ type: 'varchar' })
  phone: string;

  @Column({ type: 'varchar' })
  email: string;
}
