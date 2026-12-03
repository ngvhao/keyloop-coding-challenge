import { Module } from '@nestjs/common';
import { DealershipRepository } from './repositories/dealership.repository';
import { DealershipOpeningHoursRepository } from './repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from './repositories/service-bay.repository';

const REPOSITORIES = [
  DealershipRepository,
  DealershipOpeningHoursRepository,
  ServiceBayRepository,
];

@Module({ providers: REPOSITORIES, exports: REPOSITORIES })
export class DealershipsModule {}
