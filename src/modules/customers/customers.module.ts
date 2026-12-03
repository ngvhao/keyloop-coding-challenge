import { Module } from '@nestjs/common';
import { CustomerRepository } from './repositories/customer.repository';
import { VehicleRepository } from './repositories/vehicle.repository';

const REPOSITORIES = [CustomerRepository, VehicleRepository];

@Module({ providers: REPOSITORIES, exports: REPOSITORIES })
export class CustomersModule {}
