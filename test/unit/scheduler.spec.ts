import { windowOn } from '../../src/shared/utils/time';
import { schedule } from '../../src/modules/scheduling/scheduler';
import type {
  ScheduleInput,
  SchedulerBay,
  SchedulerTechnician,
} from '../../src/shared/types/scheduler.types';

const ZONE = 'Asia/Ho_Chi_Minh';
const at = (t: string) => windowOn('2027-03-01', t, t, ZONE).start;
const span = (a: string, b: string) => ({ start: at(a), end: at(b) });

const OIL = {
  serviceTypeId: 'oil',
  durationMinutes: 30,
  requiredSkillId: 'MAINT',
};
const ROT = {
  serviceTypeId: 'rot',
  durationMinutes: 45,
  requiredSkillId: 'MAINT',
};
const ALN = {
  serviceTypeId: 'aln',
  durationMinutes: 60,
  requiredSkillId: 'ALIGN',
};

const B1: SchedulerBay = {
  id: 'B1',
  name: 'B1',
  isActive: true,
  serviceTypeIds: ['oil', 'rot'],
};
const B3: SchedulerBay = {
  id: 'B3',
  name: 'B3',
  isActive: true,
  serviceTypeIds: ['aln'],
};
const TA: SchedulerTechnician = {
  id: 'A',
  fullName: 'A',
  isActive: true,
  skillIds: ['MAINT'],
  shift: span('08:00', '17:00'),
};
const TB: SchedulerTechnician = {
  id: 'B',
  fullName: 'B',
  isActive: true,
  skillIds: ['ALIGN'],
  shift: span('08:00', '17:00'),
};

function input(
  o: Partial<ScheduleInput> & { arrival?: string } = {},
): ScheduleInput {
  return {
    arrivalAt: at(o.arrival ?? '08:00'),
    openingWindow: span('08:00', '17:00'),
    services: [OIL],
    bays: [B1, B3],
    technicians: [TA, TB],
    busy: { bays: {}, technicians: {} },
    ...o,
  };
}

function segs(r: ReturnType<typeof schedule>) {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r.segments;
}

describe('schedule', () => {
  it('places single service at arrival', () => {
    expect(segs(schedule(input()))[0]).toMatchObject({
      bayId: 'B1',
      technicianId: 'A',
      start: at('08:00'),
      end: at('08:30'),
    });
  });

  it('waits for busy bay', () => {
    const r = segs(
      schedule(
        input({
          services: [OIL, ALN],
          busy: { bays: { B3: [span('08:00', '09:15')] }, technicians: {} },
        }),
      ),
    );
    expect(r[1]).toMatchObject({
      bayId: 'B3',
      technicianId: 'B',
      start: at('09:15'),
      end: at('10:15'),
    });
  });

  it('waits for busy technician', () => {
    const r = segs(
      schedule(
        input({
          busy: { bays: {}, technicians: { A: [span('08:00', '09:00')] } },
        }),
      ),
    );
    expect(r[0]).toMatchObject({ start: at('09:00'), end: at('09:30') });
  });

  it('ignores technician without skill', () => {
    const r = schedule(
      input({
        busy: { bays: {}, technicians: { A: [span('08:00', '17:00')] } },
      }),
    );
    expect(r).toEqual({
      ok: false,
      reason: 'NO_CAPACITY',
      serviceTypeId: 'oil',
    });
  });

  it('ignores bay not mapped to service', () => {
    const r = schedule(
      input({
        busy: { bays: { B1: [span('08:00', '17:00')] }, technicians: {} },
      }),
    );
    expect(r).toMatchObject({ ok: false, reason: 'NO_CAPACITY' });
  });

  it('ignores inactive bay and technician', () => {
    expect(schedule(input({ bays: [{ ...B1, isActive: false }, B3] }))).toEqual(
      {
        ok: false,
        reason: 'SERVICE_NOT_OFFERED',
        serviceTypeId: 'oil',
      },
    );
    expect(
      schedule(input({ technicians: [{ ...TA, isActive: false }, TB] })),
    ).toEqual({
      ok: false,
      reason: 'SERVICE_NOT_OFFERED',
      serviceTypeId: 'oil',
    });
  });

  it('reports NO_CAPACITY when the only skilled technician has no shift', () => {
    const r = schedule(input({ technicians: [{ ...TA, shift: null }, TB] }));
    expect(r).toEqual({
      ok: false,
      reason: 'NO_CAPACITY',
      serviceTypeId: 'oil',
    });
  });

  it('allows back-to-back', () => {
    const r = segs(
      schedule(
        input({
          busy: {
            bays: { B1: [span('07:30', '08:00')] },
            technicians: { A: [span('07:30', '08:00')] },
          },
        }),
      ),
    );
    expect(r[0].start).toBe(at('08:00'));
  });

  it('respects later shift start', () => {
    const r = segs(
      schedule(
        input({ technicians: [{ ...TA, shift: span('10:00', '17:00') }, TB] }),
      ),
    );
    expect(r[0]).toMatchObject({ start: at('10:00'), end: at('10:30') });
  });

  it('respects shift end before closing', () => {
    const r = schedule(
      input({
        arrival: '11:45',
        technicians: [{ ...TA, shift: span('08:00', '12:00') }, TB],
      }),
    );
    expect(r).toMatchObject({ ok: false, reason: 'NO_CAPACITY' });
  });

  it('fails when cannot finish before close', () => {
    expect(schedule(input({ arrival: '16:45' }))).toMatchObject({
      ok: false,
      reason: 'NO_CAPACITY',
    });
  });

  it('rejects closed day and arrival outside hours', () => {
    expect(schedule(input({ openingWindow: null }))).toMatchObject({
      ok: false,
      reason: 'DEALERSHIP_CLOSED',
    });
    expect(schedule(input({ arrival: '07:59' }))).toMatchObject({
      ok: false,
      reason: 'DEALERSHIP_CLOSED',
    });
    expect(schedule(input({ arrival: '17:00' }))).toMatchObject({
      ok: false,
      reason: 'DEALERSHIP_CLOSED',
    });
  });

  it('keeps previous bay and technician when free', () => {
    const aBay: SchedulerBay = {
      id: 'X',
      name: 'A-Bay',
      isActive: true,
      serviceTypeIds: ['oil', 'rot'],
    };
    const anh: SchedulerTechnician = { ...TA, fullName: 'Anh' };
    const cuong: SchedulerTechnician = { ...TA, id: 'C', fullName: 'Cuong' };
    const r = segs(
      schedule(
        input({
          services: [OIL, ROT],
          bays: [B1, aBay, B3],
          technicians: [anh, cuong, TB],
          busy: {
            bays: { X: [span('08:00', '08:30')] },
            technicians: { A: [span('08:00', '08:30')] },
          },
        }),
      ),
    );
    expect(r[0]).toMatchObject({
      bayId: 'B1',
      technicianId: 'C',
      start: at('08:00'),
    });
    expect(r[1]).toMatchObject({
      bayId: 'B1',
      technicianId: 'C',
      start: at('08:30'),
    });
  });

  it('deterministic tie-break by name then id', () => {
    const b0: SchedulerBay = {
      id: 'Z',
      name: 'Alpha',
      isActive: true,
      serviceTypeIds: ['oil'],
    };
    const r = segs(schedule(input({ bays: [B1, b0, B3] })));
    expect(r[0].bayId).toBe('Z');
  });

  it('equal names fall back to the lowest id', () => {
    const bz: SchedulerBay = { ...B1, id: 'Z', name: 'Same' };
    const ba: SchedulerBay = { ...B1, id: 'A', name: 'Same' };
    const r = segs(schedule(input({ bays: [bz, ba, B3] })));
    expect(r[0].bayId).toBe('A');
  });

  it('segments are sequential and in order', () => {
    const r = segs(schedule(input({ services: [OIL, ROT, ALN] })));
    expect(r.map((s) => s.sequence)).toEqual([1, 2, 3]);
    expect(r[1].start).toBeGreaterThanOrEqual(r[0].end);
    expect(r[2].start).toBeGreaterThanOrEqual(r[1].end);
  });
});
