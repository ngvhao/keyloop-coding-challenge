import { Appointment } from '../entities/appointment.entity';
import { formatLocal } from './time';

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
  status: 'CONFIRMED' | 'CANCELLED';
  dealershipId: string;
  customerId: string;
  vehicleId: string;
  arrivalAt: string;
  estimatedCompletionAt: string;
  notes: string | null;
  cancelledAt: string | null;
  services: AppointmentSegmentView[];
}

export function toView(a: Appointment, zone: string): AppointmentView {
  return {
    id: a.id,
    status: a.status,
    dealershipId: a.dealershipId,
    customerId: a.customerId,
    vehicleId: a.vehicleId,
    arrivalAt: formatLocal(a.arrivalAt, zone),
    estimatedCompletionAt: formatLocal(a.estimatedCompletionAt, zone),
    notes: a.notes,
    cancelledAt: a.cancelledAt ? formatLocal(a.cancelledAt, zone) : null,
    services: [...a.segments]
      .sort((x, y) => x.sequence - y.sequence)
      .map((s) => ({
        sequence: s.sequence,
        serviceTypeId: s.serviceTypeId,
        bayId: s.bayId,
        technicianId: s.technicianId,
        startAt: formatLocal(s.startAt, zone),
        endAt: formatLocal(s.endAt, zone),
        durationMinutes: s.durationMinutes,
      })),
  };
}
