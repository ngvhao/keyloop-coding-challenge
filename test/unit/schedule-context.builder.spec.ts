import { AppointmentSegment } from '../../src/modules/appointments/entities/appointment-segment.entity';
import { DealershipOpeningHours } from '../../src/modules/dealerships/entities/dealership-opening-hours.entity';
import { ServiceBay } from '../../src/modules/dealerships/entities/service-bay.entity';
import { ServiceType } from '../../src/modules/service-types/entities/service-type.entity';
import { Technician } from '../../src/modules/technicians/entities/technician.entity';
import { TechnicianWorkingHours } from '../../src/modules/technicians/entities/technician-working-hours.entity';
import { buildScheduleContext } from '../../src/modules/scheduling/schedule-context.builder';
import { windowOn } from '../../src/shared/utils/time';
import type { ScheduleContextSource } from '../../src/shared/types/appointment.types';

const ZONE = 'Asia/Ho_Chi_Minh';
const DAY = { date: '2027-03-01', isoWeekday: 1 };
const at = (t: string) => windowOn(DAY.date, t, t, ZONE).start;

const oil = {
  id: 'oil',
  durationMinutes: 30,
  requiredSkillId: 'MAINT',
  isActive: true,
} as ServiceType;
const bay = {
  id: 'B1',
  name: 'Bay 1',
  isActive: true,
  serviceTypes: [oil],
} as ServiceBay;
const techA = {
  id: 'A',
  fullName: 'Tech A',
  isActive: true,
  skills: [{ id: 'MAINT' }],
} as Technician;
const techB = {
  id: 'B',
  fullName: 'Tech B',
  isActive: false,
  skills: [],
} as unknown as Technician;
const hours = {
  openTime: '08:00:00',
  closeTime: '17:30:00',
} as DealershipOpeningHours;
const shiftA = {
  technicianId: 'A',
  startTime: '08:00:00',
  endTime: '12:00:00',
} as TechnicianWorkingHours;
const seg = (bayId: string, technicianId: string, from: string, to: string) =>
  ({
    bayId,
    technicianId,
    startAt: new Date(at(from)),
    endAt: new Date(at(to)),
  }) as AppointmentSegment;

const source = (
  o: Partial<ScheduleContextSource> = {},
): ScheduleContextSource => ({
  day: DAY,
  openingHours: hours,
  serviceTypes: [oil],
  bays: [bay],
  technicians: [techA, techB],
  shifts: [shiftA],
  busySegments: [],
  zone: ZONE,
  ...o,
});

describe('buildScheduleContext', () => {
  it('maps entities to scheduler input', () => {
    const ctx = buildScheduleContext(source());
    expect(ctx.openingWindow).toEqual({ start: at('08:00'), end: at('17:30') });
    expect(ctx.services).toEqual([
      { serviceTypeId: 'oil', durationMinutes: 30, requiredSkillId: 'MAINT' },
    ]);
    expect(ctx.bays).toEqual([
      { id: 'B1', name: 'Bay 1', isActive: true, serviceTypeIds: ['oil'] },
    ]);
    expect(ctx.technicians[0]).toEqual({
      id: 'A',
      fullName: 'Tech A',
      isActive: true,
      skillIds: ['MAINT'],
      shift: { start: at('08:00'), end: at('12:00') },
    });
  });

  it('has no opening window when the dealership is closed that day', () => {
    expect(
      buildScheduleContext(source({ openingHours: null })).openingWindow,
    ).toBeNull();
  });

  it('gives a technician without a shift row shift: null', () => {
    const ctx = buildScheduleContext(source());
    expect(ctx.technicians.find((t) => t.id === 'B')?.shift).toBeNull();
  });

  it("groups busy windows per bay and per technician, only for this dealership's resources", () => {
    const ctx = buildScheduleContext(
      source({
        busySegments: [
          seg('B1', 'X', '09:00', '09:30'), // our bay, other dealership's tech
          seg('OTHER', 'A', '10:00', '10:45'), // other bay, our tech
          seg('B1', 'A', '11:00', '11:30'),
        ],
      }),
    );
    expect(ctx.busy).toEqual({
      bays: {
        B1: [
          { start: at('09:00'), end: at('09:30') },
          { start: at('11:00'), end: at('11:30') },
        ],
      },
      technicians: {
        A: [
          { start: at('10:00'), end: at('10:45') },
          { start: at('11:00'), end: at('11:30') },
        ],
      },
    });
  });
});
