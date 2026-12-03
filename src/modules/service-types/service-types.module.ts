import { Module } from '@nestjs/common';
import { ServiceTypeRepository } from './repositories/service-type.repository';

@Module({
  providers: [ServiceTypeRepository],
  exports: [ServiceTypeRepository],
})
export class ServiceTypesModule {}
