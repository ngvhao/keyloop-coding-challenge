import type {
  PlannedSegment,
  ScheduleInput,
  ScheduleResult,
  SchedulerBay,
  SchedulerTechnician,
} from '../../shared/types/scheduler.types';
import type { Window } from '../../shared/types/time.types';
import { MS_PER_MINUTE } from '../../shared/constants/time.constants';

/**
 * Checks whether `[start, end)` overlaps any busy window (half-open, so back-to-back is allowed).
 * @param ws Busy windows of one resource, or `undefined` when it has none.
 * @param start Candidate start, epoch milliseconds.
 * @param end Candidate end, epoch milliseconds.
 * @returns `true` when at least one window overlaps.
 */
const overlaps = (ws: Window[] | undefined, start: number, end: number) =>
  (ws ?? []).some((w) => w.start < end && w.end > start);

/**
 * Compares two strings by code unit. `localeCompare` is avoided because it depends on the host ICU locale.
 * @returns Negative, zero or positive, like a sort comparator.
 */
const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

/**
 * Builds a deterministic comparator: by name, then by id when names are equal.
 * @param name Reads the name of an item.
 * @param id Reads the id of an item.
 * @returns A sort comparator.
 */
const byName =
  <T>(name: (x: T) => string, id: (x: T) => string) =>
  (a: T, b: T) =>
    cmp(name(a), name(b)) || cmp(id(a), id(b));

/**
 * Chooses one free resource. Keeps the previous segment's bay or technician when it is still free
 * (the car does not move, no handover); otherwise takes the lowest name, then the lowest id.
 * @param free Free resources; must not be empty.
 * @param prevId Id used by the previous segment, or `null` for the first segment.
 * @param name Reads the name used for ordering.
 * @returns The chosen resource.
 */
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

/**
 * Plans every requested service, in customer order, as a segment with one bay and one technician.
 * Each segment starts at the earliest time after the previous one ends when an active bay that offers
 * the service and an active, on-shift technician with the required skill are both free for the whole
 * duration, and it must end before closing. Greedy placement gives the earliest completion for the
 * given order. Pure function, no I/O.
 * @param input Arrival time, the day's opening window, services, bays, technicians with their shift
 *   and the busy windows per bay and per technician (all times in epoch milliseconds).
 * @returns `{ ok: true, segments }`, or `{ ok: false, reason }` with `DEALERSHIP_CLOSED` (closed day or
 *   arrival outside opening hours), `SERVICE_NOT_OFFERED` (no active bay or skilled active technician
 *   at all) or `NO_CAPACITY` (cannot fit before closing); the last two include `serviceTypeId`.
 */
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
