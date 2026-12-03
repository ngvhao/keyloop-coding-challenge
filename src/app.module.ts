import { Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LoggerModule } from 'nestjs-pino';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppointmentsController } from './controllers/appointments.controller';
import { config } from './common/config';
import { MetricsService } from './common/metrics';
import { HealthController } from './controllers/health.controller';
import { MetricsController } from './controllers/metrics.controller';
import { CLOCK, systemClock } from './common/clock';
import { dataSourceOptions } from './common/data-source';
import { AppointmentRepository } from './repositories/appointment.repository';
import { AppointmentSegmentRepository } from './repositories/appointment-segment.repository';
import { CustomerRepository } from './repositories/customer.repository';
import { DealershipRepository } from './repositories/dealership.repository';
import { DealershipOpeningHoursRepository } from './repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from './repositories/service-bay.repository';
import { ServiceTypeRepository } from './repositories/service-type.repository';
import { TechnicianRepository } from './repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from './repositories/technician-working-hours.repository';
import { VehicleRepository } from './repositories/vehicle.repository';
import type { LoggedRequest } from './shared/types/logging.types';
import { HEALTH_PATH, METRICS_PATH } from './shared/constants/route.constants';
import { AppointmentsService } from './services/appointments.service';
import { ScheduleContextService } from './services/schedule-context.service';

export const REPOSITORIES = [
  DealershipRepository,
  DealershipOpeningHoursRepository,
  ServiceTypeRepository,
  ServiceBayRepository,
  TechnicianRepository,
  TechnicianWorkingHoursRepository,
  CustomerRepository,
  VehicleRepository,
  AppointmentRepository,
  AppointmentSegmentRepository,
];

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.logLevel,
        genReqId: (req, res) => {
          const id = req.headers['x-request-id'] || randomUUID();
          res.setHeader('X-Request-Id', id);
          return id;
        },
        redact: ['req.headers.authorization'],
        serializers: {
          req: (req: LoggedRequest) => ({
            id: req.id,
            method: req.method,
            url: req.url,
          }),
        },
        autoLogging: {
          ignore: (req) => req.url === METRICS_PATH || req.url === HEALTH_PATH,
        },
      },
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...dataSourceOptions(), migrationsRun: true }),
    }),
  ],
  controllers: [AppointmentsController, MetricsController, HealthController],
  providers: [
    AppointmentsService,
    ScheduleContextService,
    MetricsService,
    ...REPOSITORIES,
    { provide: CLOCK, useValue: systemClock },
  ],
})
export class AppModule {}
