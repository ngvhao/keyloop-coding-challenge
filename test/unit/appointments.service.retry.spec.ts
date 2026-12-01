import { Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { AppException } from '../../src/common/errors';
import { MetricsService } from '../../src/common/metrics';
import { AppointmentsService } from '../../src/services/appointments.service';

const ARRIVAL = '2027-03-02T08:00:00+07:00';
const NOW = Date.parse('2027-03-01T00:00:00+07:00');
const BAY = 'appointment_services_bay_no_overlap';
const VEHICLE = 'appointments_vehicle_no_overlap';

const dbError = (constraint: string) =>
  new QueryFailedError('insert', [], {
    code: '23P01',
    constraint,
  } as unknown as Error);

// The scheduler is covered by its own spec; here it always finds a slot.
jest.mock('../../src/services/scheduler', () => ({
  schedule: () => ({
    ok: true,
    segments: [
      {
        sequence: 1,
        serviceTypeId: 'st',
        bayId: 'bay',
        technicianId: 'tech',
        start: Date.parse('2027-03-02T08:00:00+07:00'),
        end: Date.parse('2027-03-02T08:30:00+07:00'),
        durationMinutes: 30,
      },
    ],
  }),
}));

const stored = {
  id: 'a1',
  status: 'CONFIRMED',
  dealershipId: 'd1',
  customerId: 'c1',
  vehicleId: 'v1',
  arrivalAt: new Date(NOW),
  estimatedCompletionAt: new Date(NOW),
  notes: null,
  cancelledAt: null,
  segments: [
    {
      sequence: 1,
      serviceTypeId: 'st',
      bayId: 'bay',
      technicianId: 'tech',
      startAt: new Date(NOW),
      endAt: new Date(NOW),
      durationMinutes: 30,
    },
  ],
};

const cmd = {
  dealershipId: 'd1',
  customerId: 'c1',
  vehicleId: 'v1',
  serviceTypeIds: ['st'],
  arrivalAt: ARRIVAL,
  notes: 'secret note',
};

function setup(insert: jest.Mock, findByKey: jest.Mock = jest.fn()) {
  const ds = { transaction: (cb: (em: unknown) => unknown) => cb({}) };
  const repo = (methods: Record<string, unknown>) => methods as never;
  const metrics = new MetricsService();
  const service = new AppointmentsService(
    ds as never,
    repo({
      findById: jest.fn().mockResolvedValue({}),
      lockForBooking: jest.fn(),
    }),
    repo({ findForDay: jest.fn().mockResolvedValue(null) }),
    repo({
      findByIdsInOrder: jest
        .fn()
        .mockResolvedValue([{ id: 'st', isActive: true }]),
    }),
    repo({ findByDealershipWithServiceTypes: jest.fn().mockResolvedValue([]) }),
    repo({ findByDealershipWithSkills: jest.fn().mockResolvedValue([]) }),
    repo({ findForDay: jest.fn().mockResolvedValue([]) }),
    repo({ findById: jest.fn().mockResolvedValue({}) }),
    repo({ findById: jest.fn().mockResolvedValue({ customerId: 'c1' }) }),
    repo({ findByIdempotencyKey: findByKey, insertWithSegments: insert }),
    repo({ findConfirmedOverlapping: jest.fn().mockResolvedValue([]) }),
    { now: () => NOW },
    metrics,
  );
  const logSpy = jest
    .spyOn(Logger.prototype, 'log')
    .mockImplementation(() => undefined);
  const text = async (name: string) =>
    (await metrics.registry.getSingleMetricAsString(name)).split('\n');
  return { service, text, logSpy };
}

describe('AppointmentsService.book retry and observability', () => {
  afterEach(() => jest.restoreAllMocks());

  it('gives up after 3 attempts with CONCURRENT_CONFLICT', async () => {
    const insert = jest.fn().mockRejectedValue(dbError(BAY));
    const { service, text, logSpy } = setup(insert);
    const err = await service.book(cmd).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppException);
    expect((err as AppException).code).toBe('CONCURRENT_CONFLICT');
    expect((err as AppException).getStatus()).toBe(409);
    expect(insert).toHaveBeenCalledTimes(3);
    expect(await text('booking_retries_total')).toContain(
      'booking_retries_total 2',
    );
    expect(await text('booking_requests_total')).toContain(
      'booking_requests_total{outcome="conflict"} 1',
    );
    // one outcome line: ids and counts only, never body fields
    expect(logSpy).toHaveBeenCalledTimes(1);
    const line = logSpy.mock.calls[0][0] as Record<string, unknown>;
    expect(line).toMatchObject({
      dealershipId: 'd1',
      retries: 2,
      errorCode: 'CONCURRENT_CONFLICT',
    });
    expect(JSON.stringify(line)).not.toContain('secret note');
    expect(line).not.toHaveProperty('notes');
    expect(line).not.toHaveProperty('customerId');
  });

  it('vehicle overlap fails immediately without retry', async () => {
    const insert = jest.fn().mockRejectedValue(dbError(VEHICLE));
    const { service, text } = setup(insert);
    const err = await service.book(cmd).catch((e: unknown) => e);
    expect((err as AppException).code).toBe('VEHICLE_ALREADY_BOOKED');
    expect(insert).toHaveBeenCalledTimes(1);
    expect(await text('booking_retries_total')).toContain(
      'booking_retries_total 0',
    );
  });

  it('succeeds on the second attempt after one retry', async () => {
    const insert = jest
      .fn()
      .mockRejectedValueOnce(dbError(BAY))
      .mockResolvedValueOnce(stored);
    const { service, text } = setup(insert);
    const res = await service.book(cmd);
    expect(res.created).toBe(true);
    expect(await text('booking_retries_total')).toContain(
      'booking_retries_total 1',
    );
    expect(await text('booking_requests_total')).toContain(
      'booking_requests_total{outcome="confirmed"} 1',
    );
  });

  it('replays the winner when the idempotency unique constraint fires', async () => {
    const unique = new QueryFailedError('insert', [], {
      code: '23505',
      constraint: 'appointments_idempotency_key_key',
    } as unknown as Error);
    const insert = jest.fn().mockRejectedValue(unique);
    const find = jest
      .fn()
      .mockResolvedValueOnce(null) // pre-check: not yet committed
      .mockResolvedValueOnce(null) // re-check under lock: still racing
      .mockResolvedValue(stored); // after the unique violation: winner visible
    const { service, text } = setup(insert, find);
    const res = await service.book({ ...cmd, idempotencyKey: 'k1' });
    expect(res.created).toBe(false);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(await text('booking_requests_total')).toContain(
      'booking_requests_total{outcome="idempotent_replay"} 1',
    );
  });

  it('counts an unexpected non-DB error as outcome="error"', async () => {
    const insert = jest.fn().mockRejectedValue(new Error('boom'));
    const { service, text } = setup(insert);
    await expect(service.book(cmd)).rejects.toThrow('boom');
    expect(await text('booking_requests_total')).toContain(
      'booking_requests_total{outcome="error"} 1',
    );
  });
});
