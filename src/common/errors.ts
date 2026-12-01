import { HttpException } from '@nestjs/common';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'ARRIVAL_IN_PAST'
  | 'VEHICLE_NOT_OWNED'
  | 'DEALERSHIP_CLOSED'
  | 'SERVICE_NOT_OFFERED'
  | 'NO_CAPACITY'
  | 'VEHICLE_ALREADY_BOOKED'
  | 'CONCURRENT_CONFLICT'
  | 'APPOINTMENT_STARTED'
  | 'INTERNAL_ERROR';

export class AppException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    status: number,
    message: string,
  ) {
    super(message, status);
  }
}
