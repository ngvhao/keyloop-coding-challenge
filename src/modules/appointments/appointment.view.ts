import { Appointment } from './entities/appointment.entity';
import type { AppointmentView } from '../../shared/types/appointment.types';
import { formatLocal } from '../../shared/utils/time';

/**
 * Maps an appointment entity (with its segments loaded) to the API response shape.
 * @param a Appointment entity; `segments` must be loaded.
 * @param zone IANA time zone used to format every timestamp.
 * @returns The appointment view with segments sorted by `sequence`.
 */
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
