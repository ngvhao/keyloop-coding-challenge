/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call -- supertest bodies are untyped JSON */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SEED } from '../../src/database/seed/seed-data';
import { createTestApp } from './setup/app';

describe('Appointments API', () => {
  let app: INestApplication;
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  const body = (over: Record<string, unknown> = {}) => ({
    dealershipId: SEED.dealerships.hanoi,
    customerId: SEED.customers.nguyenVanAn,
    vehicleId: SEED.vehicles.anSedan,
    serviceTypeIds: [SEED.serviceTypes.oilChange, SEED.serviceTypes.alignment],
    arrivalAt: '2027-03-02T08:00:00+07:00',
    ...over,
  });
  const post = (b: object, key?: string) => {
    const r = request(app.getHttpServer()).post('/appointments');
    if (key) r.set('Idempotency-Key', key);
    return r.send(b);
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });
  afterAll(async () => ctx?.stop());

  it('treats a blank Idempotency-Key as absent (two different bookings both 201)', async () => {
    const send = (b: object) =>
      request(app.getHttpServer())
        .post('/appointments')
        .set('Idempotency-Key', '')
        .send(b);
    await send(body({ arrivalAt: '2027-03-05T08:00:00+07:00' })).expect(201);
    await send(
      body({
        arrivalAt: '2027-03-05T14:00:00+07:00',
        vehicleId: SEED.vehicles.anSedan,
      }),
    ).expect(201);
  });

  it('POST books and returns envelope 201; GET by id and list return it; cancel frees the slot', async () => {
    const res = await post(body()).expect(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.services).toHaveLength(2);
    expect(res.body.data.arrivalAt).toMatch(/\+07:00$/);
    const id = res.body.data.id;

    const got = await request(app.getHttpServer())
      .get(`/appointments/${id}`)
      .expect(200);
    expect(got.body.data.id).toBe(id);

    const list = await request(app.getHttpServer())
      .get('/appointments')
      .query({ dealershipId: SEED.dealerships.hanoi, date: '2027-03-02' })
      .expect(200);
    expect(list.body.data.map((a: { id: string }) => a.id)).toContain(id);

    const cancelled = await request(app.getHttpServer())
      .post(`/appointments/${id}/cancel`)
      .expect(200);
    expect(cancelled.body.data.status).toBe('CANCELLED');

    await post(body()).expect(201);
  });

  it.each([
    ['arrivalAt has no offset', { arrivalAt: '2027-03-03T08:00:00' }],
    [
      'duplicate serviceTypeIds',
      {
        serviceTypeIds: [
          SEED.serviceTypes.oilChange,
          SEED.serviceTypes.oilChange,
        ],
      },
    ],
    ['empty serviceTypeIds', { serviceTypeIds: [] }],
    ['unknown field', { foo: 'bar' }],
  ])('400 on %s', async (_n, over) => {
    const res = await post(body(over)).expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('400 on malformed UUID path', async () => {
    const res = await request(app.getHttpServer())
      .get('/appointments/abc')
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('400 on impossible list date', async () => {
    const res = await request(app.getHttpServer())
      .get('/appointments')
      .query({ dealershipId: SEED.dealerships.hanoi, date: '2027-13-45' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  it('Idempotency-Key replay returns 200 same id', async () => {
    const b = body({ arrivalAt: '2027-03-04T08:00:00+07:00' });
    const first = await post(b, 'key-1').expect(201);
    const again = await post(b, 'key-1').expect(200);
    expect(again.body.data.id).toBe(first.body.data.id);
  });

  it('404 envelope for unknown appointment', async () => {
    const res = await request(app.getHttpServer())
      .get('/appointments/00000000-0000-4000-8000-000000000000')
      .expect(404);
    expect(res.body).toMatchObject({ success: false, code: 'NOT_FOUND' });
  });
});
