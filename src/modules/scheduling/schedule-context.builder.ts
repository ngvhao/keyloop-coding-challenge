import type {
  ScheduleContext,
  ScheduleContextSource,
} from '../../shared/types/appointment.types';
import type { BusyWindows } from '../../shared/types/scheduler.types';
import { windowOn } from '../../shared/utils/time';

/**
 * Maps the rows loaded for one booking day to scheduler input.
 * @param source Rows loaded for the day (opening hours, service types, bays, technicians, shifts, busy segments) and the time zone.
 * @returns Scheduler input without `arrivalAt`.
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
