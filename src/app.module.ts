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
import { AppointmentsRepository } from './repositories/appointments.repository';
import { SchedulingRepository } from './repositories/scheduling.repository';
import { AppointmentsService } from './services/appointments.service';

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
          req: (req: { id: string; method: string; url: string }) => ({
            id: req.id,
            method: req.method,
            url: req.url,
          }),
        },
        autoLogging: {
          ignore: (req) => req.url === '/metrics' || req.url === '/health',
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
    MetricsService,
    AppointmentsRepository,
    SchedulingRepository,
    { provide: CLOCK, useValue: systemClock },
  ],
})
export class AppModule {}
