import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Histogram,
  Registry,
} from 'prom-client';

@Injectable()
export class MetricsService {
  // Per-instance registry so several apps in one test process do not collide.
  readonly registry = new Registry();
  readonly bookingRequests = new Counter({
    name: 'booking_requests_total',
    help: 'Booking requests by outcome',
    labelNames: ['outcome'],
    registers: [this.registry],
  });
  readonly bookingDuration = new Histogram({
    name: 'booking_duration_seconds',
    help: 'Booking duration in seconds',
    registers: [this.registry],
  });
  readonly bookingRetries = new Counter({
    name: 'booking_retries_total',
    help: 'Booking retries after exclusion-constraint conflicts',
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry });
  }
}
