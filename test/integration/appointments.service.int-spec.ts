import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CLOCK } from '../../src/common/clock';
import { dataSourceOptions } from '../../src/common/data-source';
import { AppException } from '../../src/common/errors';
import { MetricsService } from '../../src/common/metrics';
import { AppointmentsRepository } from '../../src/repositories/appointments.repository';
import { SchedulingRepository } from '../../src/repositories/scheduling.repository';
import { AppointmentsService } from '../../src/services/appointments.service';
import type { BookAppointmentCommand } from '../../src/types/appointment.types';
import { runSeed } from '../../src/seed/seed';
import { SEED } from '../../src/seed/seed-data';
import { startDb, truncateAll } from './setup/pg';

const NOW = Date.parse('2027-02-28T00:00:00+07:00');

describe('AppointmentsService', () => {
  let db: Awaited<ReturnType<typeof startDb>>;
  let ds: DataSource;
  let service: AppointmentsService;
  let close: () => Promise<void>;
  const clock = { now: () => NOW };

  const cmd = (
    over: Partial<BookAppointmentCommand> = {},
  ): BookAppointmentCommand => ({
    dealershipId: SEED.dealerships.hanoi,
    customerId: SEED.customers.nguyenVanAn,
    vehicleId: SEED.vehicles.anSedan,
    serviceTypeIds: [SEED.serviceTypes.oilChange],
    arrivalAt: '2027-03-01T08:00:00+07:00',
    ...over,
  });

  const codeOf = (p: Promise<unknown>) =>
    p.then(
      () => 'resolved',
      (e: unknown) => (e instanceof AppException ? e.code : e),
    );

  beforeAll(async () => {
    db = await startDb();
    ds = db.dataSource;
    const mod = await Test.createTestingModule({
      imports: [TypeOrmModule.forRoot(dataSourceOptions(db.url))],
      providers: [
        AppointmentsService,
        MetricsService,
        AppointmentsRepository,
        SchedulingRepository,
        { provide: CLOCK, useValue: clock },
      ],
    }).compile();
    service = mod.get(AppointmentsService);
    close = () => mod.close();
  });
  afterAll(async () => {
    await close();
    await db.stop();
  });

  beforeEach(async () => {
    clock.now = () => NOW;
    await truncateAll(ds);
    await runSeed(ds);
  });

  it('books oil change + alignment with waiting', async () => {
    await service.book(
      cmd({
        vehicleId: SEED.vehicles.anSuv,
        serviceTypeIds: [SEED.serviceTypes.alignment],
        arrivalAt: '2027-03-01T08:15:00+07:00',
      }),
    );
    const { appointment, created } = await service.book(
      cmd({
        serviceTypeIds: [
          SEED.serviceTypes.oilChange,
          SEED.serviceTypes.alignment,
        ],
      }),
    );
    expect(created).toBe(true);
    expect(appointment.services).toHaveLength(2);
    expect(appointment.services[0].startAt).toBe(
      '2027-03-01T08:00:00.000+07:00',
    );
    expect(appointment.services[1]).toMatchObject({
      sequence: 2,
      bayId: SEED.bays.hanoiAlignment,
      startAt: '2027-03-01T09:15:00.000+07:00',
    });
    expect(appointment.estimatedCompletionAt).toBe(
      appointment.services[1].endAt,
    );
  });

  it('accepts Z offset and uses VN local day', async () => {
    const { appointment } = await service.book(
      cmd({ arrivalAt: '2027-03-01T01:00:00Z' }),
    );
    expect(appointment.arrivalAt).toBe('2027-03-01T08:00:00.000+07:00');
    expect(
      await codeOf(service.book(cmd({ arrivalAt: '2027-03-06T23:30:00Z' }))),
    ).toBe('DEALERSHIP_CLOSED');
  });

  it('rejects past arrival', async () => {
    expect(
      await codeOf(
        service.book(cmd({ arrivalAt: '2027-02-27T08:00:00+07:00' })),
      ),
    ).toBe('ARRIVAL_IN_PAST');
  });

  it('rejects vehicle of another customer', async () => {
    expect(
      await codeOf(service.book(cmd({ vehicleId: SEED.vehicles.binhEv }))),
    ).toBe('VEHICLE_NOT_OWNED');
  });

  it('rejects inactive service type', async () => {
    expect(
      await codeOf(
        service.book(
          cmd({ serviceTypeIds: [SEED.serviceTypes.generalInspection] }),
        ),
      ),
    ).toBe('SERVICE_NOT_OFFERED');
  });

  it('rejects unknown ids', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    for (const over of [
      { dealershipId: unknown },
      { customerId: unknown },
      { vehicleId: unknown },
      { serviceTypeIds: [unknown] },
    ]) {
      expect(await codeOf(service.book(cmd(over)))).toBe('NOT_FOUND');
    }
    expect(await codeOf(service.getById(unknown))).toBe('NOT_FOUND');
  });

  it('rejects overlapping vehicle booking', async () => {
    await service.book(cmd());
    expect(await codeOf(service.book(cmd()))).toBe('VEHICLE_ALREADY_BOOKED');
  });

  it('returns NO_CAPACITY near closing', async () => {
    expect(
      await codeOf(
        service.book(cmd({ arrivalAt: '2027-03-06T11:50:00+07:00' })),
      ),
    ).toBe('NO_CAPACITY');
  });

  it('idempotency key returns same appointment', async () => {
    const first = await service.book(cmd({ idempotencyKey: 'k1' }));
    const second = await service.book(cmd({ idempotencyKey: 'k1' }));
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.appointment.id).toBe(first.appointment.id);
  });

  it('concurrent same idempotency key creates one', async () => {
    const [a, b] = await Promise.all([
      service.book(cmd({ idempotencyKey: 'k2' })),
      service.book(cmd({ idempotencyKey: 'k2' })),
    ]);
    expect(a.appointment.id).toBe(b.appointment.id);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    const [{ c }] = await ds.query<{ c: string }[]>(
      `SELECT count(*) c FROM appointments`,
    );
    expect(Number(c)).toBe(1);
  });

  it('cancel frees resources and is idempotent', async () => {
    const req = cmd({ serviceTypeIds: [SEED.serviceTypes.alignment] });
    const { appointment } = await service.book(req);
    const cancelled = await service.cancel(appointment.id);
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(await service.cancel(appointment.id)).toEqual(cancelled);
    expect((await service.getById(appointment.id)).status).toBe('CANCELLED');
    const rebooked = await service.book(req);
    expect(rebooked.appointment.services[0]).toMatchObject({
      bayId: SEED.bays.hanoiAlignment,
      startAt: '2027-03-01T08:00:00.000+07:00',
    });
  });

  it('cancel after arrival', async () => {
    const { appointment } = await service.book(cmd());
    clock.now = () => Date.parse('2027-03-01T08:00:00+07:00');
    expect(await codeOf(service.cancel(appointment.id))).toBe(
      'APPOINTMENT_STARTED',
    );
  });

  it('listForDay returns only that local day', async () => {
    const { appointment } = await service.book(cmd());
    await service.book(cmd({ arrivalAt: '2027-03-02T08:00:00+07:00' }));
    const list = await service.listForDay(SEED.dealerships.hanoi, '2027-03-01');
    expect(list.map((a) => a.id)).toEqual([appointment.id]);
  });
});
