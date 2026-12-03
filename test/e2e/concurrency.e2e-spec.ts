/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped JSON */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { SEED } from '../../src/database/seed/seed-data';
import { createTestApp } from './setup/app';

describe('Concurrent booking', () => {
  let app: INestApplication;
  let ds: DataSource;
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const vehicleIds: string[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    ({ app, ds } = ctx);
    for (let i = 0; i < 20; i++) {
      const rows: { id: string }[] = await ds.query(
        `INSERT INTO vehicles (customer_id, vin, plate_number, make, model, year)
         VALUES ($1, $2, $3, 'Test', 'Car', 2024) RETURNING id`,
        [
          SEED.customers.nguyenVanAn,
          `CONC${String(i).padStart(13, '0')}`,
          `99X-${i}`,
        ],
      );
      vehicleIds.push(rows[0].id);
    }
  });
  afterAll(async () => ctx?.stop());

  it('20 parallel alignment bookings: exactly 9 succeed, 11 NO_CAPACITY, no overlaps', async () => {
    const results = await Promise.all(
      vehicleIds.map((vehicleId) =>
        request(app.getHttpServer())
          .post('/appointments')
          .send({
            dealershipId: SEED.dealerships.hanoi,
            customerId: SEED.customers.nguyenVanAn,
            vehicleId,
            serviceTypeIds: [SEED.serviceTypes.alignment],
            arrivalAt: '2027-03-01T08:00:00+07:00',
          }),
      ),
    );
    const ok = results.filter((r) => r.status === 201);
    const full = results.filter((r) => r.status === 409);
    expect(ok).toHaveLength(9);
    expect(full).toHaveLength(11);
    expect(full.every((r) => r.body.code === 'NO_CAPACITY')).toBe(true);

    const starts = ok
      .map((r) => (r.body.data.services[0].startAt as string).slice(11, 16))
      .sort();
    expect(starts).toEqual([
      '08:00',
      '09:00',
      '10:00',
      '11:00',
      '12:00',
      '13:00',
      '14:00',
      '15:00',
      '16:00',
    ]);

    const overlaps: unknown[] = await ds.query(`
      SELECT 1 FROM appointment_services a
      JOIN appointment_services b ON a.id < b.id
        AND (a.bay_id = b.bay_id OR a.technician_id = b.technician_id)
        AND tstzrange(a.start_at, a.end_at, '[)') && tstzrange(b.start_at, b.end_at, '[)')
      WHERE a.status = 'CONFIRMED' AND b.status = 'CONFIRMED'`);
    expect(overlaps).toHaveLength(0);
  });
});
