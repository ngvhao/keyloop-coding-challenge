import { Module } from '@nestjs/common';
import { CLOCK, systemClock } from '../../common/clock';
import { CustomersModule } from '../customers/customers.module';
import { DealershipsModule } from '../dealerships/dealerships.module';
import { MetricsModule } from '../metrics/metrics.module';
import { ServiceTypesModule } from '../service-types/service-types.module';
import { TechniciansModule } from '../technicians/technicians.module';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { AppointmentRepository } from './repositories/appointment.repository';
import { AppointmentSegmentRepository } from './repositories/appointment-segment.repository';
import { ScheduleContextService } from './schedule-context.service';

@Module({
  imports: [
    DealershipsModule,
    TechniciansModule,
    ServiceTypesModule,
    CustomersModule,
    MetricsModule,
  ],
  controllers: [AppointmentsController],
  providers: [
    AppointmentsService,
    ScheduleContextService,
    AppointmentRepository,
    AppointmentSegmentRepository,
    { provide: CLOCK, useValue: systemClock },
  ],
})
export class AppointmentsModule {}
