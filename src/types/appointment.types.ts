import type { Appointment } from '../entities/appointment.entity';
import type { AppointmentSegment } from '../entities/appointment-segment.entity';
import type { ServiceType } from '../entities/service-type.entity';
import type { ScheduleInput } from './scheduler.types';

export type AppointmentStatus = 'CONFIRMED' | 'CANCELLED';

export interface BookAppointmentCommand {
  dealershipId: string;
  customerId: string;
  vehicleId: string;
  serviceTypeIds: string[];
  arrivalAt: string;
  notes?: string;
  idempotencyKey?: string;
}

export interface AppointmentSegmentView {
  sequence: number;
  serviceTypeId: string;
  bayId: string;
  technicianId: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
}

export interface AppointmentView {
  id: string;
  status: AppointmentStatus;
  dealershipId: string;
  customerId: string;
  vehicleId: string;
  arrivalAt: string;
  estimatedCompletionAt: string;
  notes: string | null;
  cancelledAt: string | null;
  services: AppointmentSegmentView[];
}

export interface BookResult {
  appointment: AppointmentView;
  created: boolean;
}

/** Counters collected while booking, reported in the outcome log line. */
export interface BookingStats {
  retries: number;
}

/** Label values of `booking_requests_total{outcome}`. */
export type BookingOutcome =
  | 'confirmed'
  | 'idempotent_replay'
  | 'no_capacity'
  | 'closed'
  | 'not_offered'
  | 'vehicle_conflict'
  | 'conflict'
  | 'rejected'
  | 'error';

export type AppointmentHeader = Pick<
  Appointment,
  | 'dealershipId'
  | 'customerId'
  | 'vehicleId'
  | 'status'
  | 'arrivalAt'
  | 'estimatedCompletionAt'
  | 'idempotencyKey'
  | 'notes'
>;

export type SegmentRow = Pick<
  AppointmentSegment,
  | 'sequence'
  | 'serviceTypeId'
  | 'bayId'
  | 'technicianId'
  | 'startAt'
  | 'endAt'
  | 'durationMinutes'
  | 'status'
>;

/** Everything the scheduler needs except the arrival instant. */
export type ScheduleContext = Omit<ScheduleInput, 'arrivalAt'> & {
  serviceTypes: ServiceType[];
};

/** Raw row of the busy-segment lookup. */
export interface BusySegmentRow {
  bay_id: string;
  technician_id: string;
  start_at: Date;
  end_at: Date;
}
