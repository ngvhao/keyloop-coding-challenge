import type { Appointment } from '../../modules/appointments/entities/appointment.entity';
import type { AppointmentSegment } from '../../modules/appointments/entities/appointment-segment.entity';
import type { DealershipOpeningHours } from '../../modules/dealerships/entities/dealership-opening-hours.entity';
import type { ServiceBay } from '../../modules/dealerships/entities/service-bay.entity';
import type { ServiceType } from '../../modules/service-types/entities/service-type.entity';
import type { Technician } from '../../modules/technicians/entities/technician.entity';
import type { TechnicianWorkingHours } from '../../modules/technicians/entities/technician-working-hours.entity';
import type { ScheduleInput } from './scheduler.types';
import type { LocalDay } from './time.types';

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
export type ScheduleContext = Omit<ScheduleInput, 'arrivalAt'>;

/** Rows loaded for one booking day, input of `buildScheduleContext`. */
export interface ScheduleContextSource {
  day: LocalDay;
  openingHours: DealershipOpeningHours | null;
  serviceTypes: ServiceType[];
  bays: ServiceBay[];
  technicians: Technician[];
  shifts: TechnicianWorkingHours[];
  busySegments: AppointmentSegment[];
  zone: string;
}
