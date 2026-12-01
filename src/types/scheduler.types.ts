import type { Window } from './time.types';

export interface SchedulerService {
  serviceTypeId: string;
  durationMinutes: number;
  requiredSkillId: string;
}
export interface SchedulerBay {
  id: string;
  name: string;
  isActive: boolean;
  serviceTypeIds: string[];
}
export interface SchedulerTechnician {
  id: string;
  fullName: string;
  isActive: boolean;
  skillIds: string[];
  shift: Window | null;
}
export interface BusyWindows {
  bays: Record<string, Window[]>;
  technicians: Record<string, Window[]>;
}
export interface ScheduleInput {
  arrivalAt: number;
  openingWindow: Window | null;
  services: SchedulerService[];
  bays: SchedulerBay[];
  technicians: SchedulerTechnician[];
  busy: BusyWindows;
}
export interface PlannedSegment {
  sequence: number;
  serviceTypeId: string;
  bayId: string;
  technicianId: string;
  start: number;
  end: number;
  durationMinutes: number;
}
export type ScheduleFailure =
  'DEALERSHIP_CLOSED' | 'SERVICE_NOT_OFFERED' | 'NO_CAPACITY';
export type ScheduleResult =
  | { ok: true; segments: PlannedSegment[] }
  | { ok: false; reason: ScheduleFailure; serviceTypeId?: string };
