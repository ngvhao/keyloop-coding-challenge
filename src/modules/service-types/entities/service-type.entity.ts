import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { AppBaseEntity } from '../../../common/base/base.entity';
import type { Relation } from 'typeorm';
import { Skill } from '../../technicians/entities/skill.entity';

@Entity('service_types')
export class ServiceType extends AppBaseEntity {
  @Column({ type: 'varchar', unique: true })
  code: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ name: 'duration_minutes', type: 'int' })
  durationMinutes: number;

  @Column({ name: 'required_skill_id', type: 'uuid' })
  requiredSkillId: string;

  @ManyToOne(() => Skill)
  @JoinColumn({ name: 'required_skill_id' })
  requiredSkill: Relation<Skill>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
