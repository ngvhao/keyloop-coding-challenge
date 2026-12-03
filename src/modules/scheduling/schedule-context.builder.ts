import type {
  ScheduleContext,
  ScheduleContextSource,
} from '../../shared/types/appointment.types';
import type { BusyWindows } from '../../shared/types/scheduler.types';
import { windowOn } from '../../shared/utils/time';

/**
 * Maps the rows loaded for one booking day to scheduler input. Pure function, no I/O.
 * @param source The local day, the dealership's opening hours (or `null` when closed), the requested
 *   service types in order, the dealership's bays and technicians, the technicians' shifts for that
 *   weekday, the confirmed segments that overlap the day, and the time zone.
 * @returns Opening window (`null` when closed), services, bays, technicians (with `shift: null` when
 *   they do not work that day) and busy windows grouped per bay and per technician.
 */
export function buildScheduleContext({
  day,
  openingHours,
  serviceTypes,
  bays,
  technicians,
  shifts,
  busySegments,
  zone,
}: ScheduleContextSource): ScheduleContext {
  const bayIds = bays.map((b) => b.id);
  const techIds = technicians.map((t) => t.id);
  const busy: BusyWindows = { bays: {}, technicians: {} };
  for (const s of busySegments) {
    const w = { start: s.startAt.getTime(), end: s.endAt.getTime() };
    if (bayIds.includes(s.bayId)) (busy.bays[s.bayId] ??= []).push(w);
    if (techIds.includes(s.technicianId))
      (busy.technicians[s.technicianId] ??= []).push(w);
  }

  return {
    openingWindow: openingHours
      ? windowOn(day.date, openingHours.openTime, openingHours.closeTime, zone)
      : null,
    services: serviceTypes.map((s) => ({
      serviceTypeId: s.id,
      durationMinutes: s.durationMinutes,
      requiredSkillId: s.requiredSkillId,
    })),
    bays: bays.map((b) => ({
      id: b.id,
      name: b.name,
      isActive: b.isActive,
      serviceTypeIds: b.serviceTypes.map((s) => s.id),
    })),
    technicians: technicians.map((t) => {
      const shift = shifts.find((s) => s.technicianId === t.id);
      return {
        id: t.id,
        fullName: t.fullName,
        isActive: t.isActive,
        skillIds: t.skills.map((s) => s.id),
        shift: shift
          ? windowOn(day.date, shift.startTime, shift.endTime, zone)
          : null,
      };
    }),
    busy,
  };
}
