import {
  Controller,
  Logger,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import type { HealthStatus } from '../../shared/types/health.types';

@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly log = new Logger(HealthController.name);

  constructor(private readonly ds: DataSource) {}

  @Get()
  async check(): Promise<HealthStatus> {
    try {
      // Raw SQL: a trivial round trip is the cheapest DB liveness probe.
      await this.ds.query('SELECT 1');
    } catch (e) {
      this.log.error(`health check failed: ${(e as Error).message}`);
      throw new ServiceUnavailableException('Database unavailable');
    }
    return { status: 'ok', db: 'up' };
  }
}
