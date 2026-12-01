import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentsController } from './controllers/appointments.controller';
import { CLOCK, systemClock } from './common/clock';
import { dataSourceOptions } from './common/data-source';
import { AppointmentsRepository } from './repositories/appointments.repository';
import { SchedulingRepository } from './repositories/scheduling.repository';
import { AppointmentsService } from './services/appointments.service';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => dataSourceOptions() }),
  ],
  controllers: [AppointmentsController],
  providers: [
    AppointmentsService,
    AppointmentsRepository,
    SchedulingRepository,
    { provide: CLOCK, useValue: systemClock },
  ],
})
export class AppModule {}
