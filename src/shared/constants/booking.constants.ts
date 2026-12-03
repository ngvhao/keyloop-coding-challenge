import { HttpStatus } from '@nestjs/common';
import type { BookingOutcome } from '../types/appointment.types';
import type { ErrorCode } from '../types/error.types';
import type { ScheduleFailure } from '../types/scheduler.types';

// Total tries (first + retries) when an EXCLUDE constraint rejects the insert.
export const MAX_BOOKING_ATTEMPTS = 3;

export const SCHEDULE_FAILURE_STATUS: Record<ScheduleFailure, number> = {
  DEALERSHIP_CLOSED: HttpStatus.UNPROCESSABLE_ENTITY,
  SERVICE_NOT_OFFERED: HttpStatus.UNPROCESSABLE_ENTITY,
  NO_CAPACITY: HttpStatus.CONFLICT,
};

export const BOOKING_OUTCOME_BY_CODE: Partial<
  Record<ErrorCode, BookingOutcome>
> = {
  NO_CAPACITY: 'no_capacity',
  DEALERSHIP_CLOSED: 'closed',
  SERVICE_NOT_OFFERED: 'not_offered',
  VEHICLE_ALREADY_BOOKED: 'vehicle_conflict',
  CONCURRENT_CONFLICT: 'conflict',
};
