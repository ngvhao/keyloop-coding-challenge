/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument -- supertest bodies are untyped JSON */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SEED } from '../../src/seed/seed-data';
import { createTestApp } from './setup/app';

describe('Observability', () => {
  let app: INestApplication;
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  });
  afterAll(async () => ctx.stop());

  const http = () => request(app.getHttpServer());

  it('echoes provided X-Request-Id', async () => {
    const res = await http().get('/health').set('X-Request-Id', 'abc-123');
    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('generates one when missing', async () => {
    const res = await http().get('/health');
    expect(res.headers['x-request-id']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it('GET /metrics returns Prometheus text', async () => {
    const res = await http().get('/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('booking_requests_total');
  });

  it('booking increments outcome counter', async () => {
    const res = await http()
      .post('/appointments')
      .send({
        dealershipId: SEED.dealerships.hanoi,
        customerId: SEED.customers.nguyenVanAn,
        vehicleId: SEED.vehicles.anSedan,
        serviceTypeIds: [SEED.serviceTypes.oilChange],
        arrivalAt: '2027-03-02T08:00:00+07:00',
      });
    expect(res.status).toBe(201);
    const metrics = await http().get('/metrics');
    expect(metrics.text).toContain(
      'booking_requests_total{outcome="confirmed"} 1',
    );
  });

  it('GET /health returns ok in the envelope', async () => {
    const res = await http().get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ status: 'ok', db: 'up' });
  });
});
