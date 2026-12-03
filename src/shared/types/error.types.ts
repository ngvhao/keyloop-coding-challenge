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

/** The fields of a node-postgres error that the booking flow reads. */
export interface PgDriverError {
  code?: string;
  constraint?: string;
}

/** Object body of a Nest `HttpException` response. */
export interface HttpErrorBody {
  message?: string | string[];
}
