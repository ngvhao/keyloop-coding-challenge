import { Module } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { LoggerModule } from 'nestjs-pino';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from './common/config';
import { dataSourceOptions } from './database/data-source';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DealershipsModule } from './modules/dealerships/dealerships.module';
import { HealthModule } from './modules/health/health.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { ServiceTypesModule } from './modules/service-types/service-types.module';
import { TechniciansModule } from './modules/technicians/technicians.module';
import type { LoggedRequest } from './shared/types/logging.types';
import { HEALTH_PATH, METRICS_PATH } from './shared/constants/route.constants';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.logLevel,
        transport: config.logPretty
          ? {
              target: 'pino-pretty',
              options: { singleLine: true, translateTime: 'SYS:HH:MM:ss.l' },
            }
          : undefined,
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
            // Body may hold customer data: dev logs only, never production.
            ...(config.logPretty && { body: req.raw?.body }),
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
    AppointmentsModule,
    MetricsModule,
    HealthModule,
    DealershipsModule,
    TechniciansModule,
    ServiceTypesModule,
    CustomersModule,
  ],
})
export class AppModule {}
