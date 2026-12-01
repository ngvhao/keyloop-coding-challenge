import { Column, Entity } from 'typeorm';
import { AppBaseEntity } from './base.entity';

@Entity('skills')
export class Skill extends AppBaseEntity {
  @Column({ type: 'varchar', unique: true })
  code: string;

  @Column({ type: 'varchar' })
  name: string;
}
