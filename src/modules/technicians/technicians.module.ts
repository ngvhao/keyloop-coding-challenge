import { Module } from '@nestjs/common';
import { TechnicianRepository } from './repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from './repositories/technician-working-hours.repository';

const REPOSITORIES = [TechnicianRepository, TechnicianWorkingHoursRepository];

@Module({ providers: REPOSITORIES, exports: REPOSITORIES })
export class TechniciansModule {}
