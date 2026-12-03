import type {
  PlannedSegment,
  ScheduleInput,
  ScheduleResult,
  SchedulerBay,
  SchedulerTechnician,
} from '../types/scheduler.types';
import type { Window } from '../types/time.types';
import { MS_PER_MINUTE } from '../constants/time.constants';

const overlaps = (ws: Window[] | undefined, start: number, end: number) =>
  (ws ?? []).some((w) => w.start < end && w.end > start);

// Code-unit compare: localeCompare depends on the host ICU locale.
const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const byName =
  <T>(name: (x: T) => string, id: (x: T) => string) =>
  (a: T, b: T) =>
    cmp(name(a), name(b)) || cmp(id(a), id(b));

/** Prefer the previous resource if still free; otherwise lowest name, then id. */
function pick<T extends { id: string }>(
  free: T[],
  prevId: string | null,
  name: (x: T) => string,
): T {
  return (
    free.find((x) => x.id === prevId) ??
    [...free].sort(byName(name, (x) => x.id))[0]
  );
}

export function schedule(input: ScheduleInput): ScheduleResult {
  const open = input.openingWindow;
  if (!open || input.arrivalAt < open.start || input.arrivalAt >= open.end) {
    return { ok: false, reason: 'DEALERSHIP_CLOSED' };
  }

  const candidates = input.services.map((s) => ({
    service: s,
    bays: input.bays.filter(
      (b) => b.isActive && b.serviceTypeIds.includes(s.serviceTypeId),
    ),
    techs: input.technicians.filter(
      (t) => t.isActive && t.skillIds.includes(s.requiredSkillId),
    ),
  }));
  for (const c of candidates) {
    if (!c.bays.length || !c.techs.length) {
      return {
        ok: false,
        reason: 'SERVICE_NOT_OFFERED',
        serviceTypeId: c.service.serviceTypeId,
      };
    }
  }

  const segments: PlannedSegment[] = [];
  let cursor = input.arrivalAt;
  let prevBay: string | null = null;
  let prevTech: string | null = null;

  for (const { service, bays, techs } of candidates) {
    const d = service.durationMinutes * MS_PER_MINUTE;
    const times = new Set<number>([cursor]);
    for (const b of bays)
      for (const w of input.busy.bays[b.id] ?? [])
        if (w.end >= cursor) times.add(w.end);
    const rostered = techs.filter((t) => t.shift);
    for (const t of rostered) {
      for (const w of input.busy.technicians[t.id] ?? [])
        if (w.end >= cursor) times.add(w.end);
      if (t.shift!.start >= cursor) times.add(t.shift!.start);
    }

    let placed = false;
    for (const t of [...times].sort((a, b) => a - b)) {
      if (t + d > open.end) break;
      const freeBays = bays.filter(
        (b) => !overlaps(input.busy.bays[b.id], t, t + d),
      );
      const freeTechs = rostered.filter(
        (x) =>
          x.shift!.start <= t &&
          t + d <= x.shift!.end &&
          !overlaps(input.busy.technicians[x.id], t, t + d),
      );
      if (!freeBays.length || !freeTechs.length) continue;
      const bay: SchedulerBay = pick(freeBays, prevBay, (b) => b.name);
      const tech: SchedulerTechnician = pick(
        freeTechs,
        prevTech,
        (x) => x.fullName,
      );
      segments.push({
        sequence: segments.length + 1,
        serviceTypeId: service.serviceTypeId,
        bayId: bay.id,
        technicianId: tech.id,
        start: t,
        end: t + d,
        durationMinutes: service.durationMinutes,
      });
      prevBay = bay.id;
      prevTech = tech.id;
      cursor = t + d;
      placed = true;
      break;
    }
    if (!placed) {
      return {
        ok: false,
        reason: 'NO_CAPACITY',
        serviceTypeId: service.serviceTypeId,
      };
    }
  }
  return { ok: true, segments };
}
