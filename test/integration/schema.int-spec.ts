import { DataSource } from 'typeorm';
import { startDb, truncateAll } from './setup/pg';

describe('schema', () => {
  let db: Awaited<ReturnType<typeof startDb>>;
  let ds: DataSource;
  const q = (sql: string, p: unknown[] = []) =>
    ds.query<{ id: string }[]>(sql, p);
  let ids: {
    dealership: string;
    cust: string;
    bay: string;
    tech: string;
    st: string;
  };

  beforeAll(async () => {
    db = await startDb();
    ds = db.dataSource;
  });
  afterAll(async () => db?.stop());

  beforeEach(async () => {
    await truncateAll(ds);
    const one = async (sql: string, p: unknown[] = []) =>
      (await q(sql, p))[0].id;
    const dealership = await one(
      `INSERT INTO dealerships(code,name,address) VALUES ('D','D','a') RETURNING id`,
    );
    const skill = await one(
      `INSERT INTO skills(code,name) VALUES ('S','S') RETURNING id`,
    );
    const st = await one(
      `INSERT INTO service_types(code,name,duration_minutes,required_skill_id,is_active) VALUES ('T','T',60,$1,true) RETURNING id`,
      [skill],
    );
    const bay = await one(
      `INSERT INTO service_bays(dealership_id,name,is_active) VALUES ($1,'B1',true) RETURNING id`,
      [dealership],
    );
    const tech = await one(
      `INSERT INTO technicians(dealership_id,full_name,is_active) VALUES ($1,'T',true) RETURNING id`,
      [dealership],
    );
    const cust = await one(
      `INSERT INTO customers(full_name,phone,email) VALUES ('C','1','c@x') RETURNING id`,
    );
    ids = { dealership, cust, bay, tech, st };
  });

  const day = (t: string) => `2027-03-01T${t}:00+07:00`;

  async function appt(
    vehicleVin: string,
    from: string,
    to: string,
    status = 'CONFIRMED',
  ) {
    const v = (
      await q(
        `INSERT INTO vehicles(customer_id,vin,plate_number,make,model,year) VALUES ($1,$2,'P','M','X',2020)
       ON CONFLICT (vin) DO UPDATE SET vin=EXCLUDED.vin RETURNING id`,
        [ids.cust, vehicleVin],
      )
    )[0].id;
    return (
      await q(
        `INSERT INTO appointments(dealership_id,customer_id,vehicle_id,status,arrival_at,estimated_completion_at)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [ids.dealership, ids.cust, v, status, day(from), day(to)],
      )
    )[0].id;
  }

  let seq = 0;
  async function seg(
    apptId: string,
    bay: string,
    tech: string,
    from: string,
    to: string,
    status = 'CONFIRMED',
  ) {
    return q(
      `INSERT INTO appointment_services(appointment_id,sequence,service_type_id,bay_id,technician_id,start_at,end_at,duration_minutes,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,60,$8)`,
      [apptId, ++seq, ids.st, bay, tech, day(from), day(to), status],
    );
  }

  async function secondTech() {
    return (
      await q(
        `INSERT INTO technicians(dealership_id,full_name,is_active) VALUES ($1,'T2',true) RETURNING id`,
        [ids.dealership],
      )
    )[0].id;
  }
  async function secondBay() {
    return (
      await q(
        `INSERT INTO service_bays(dealership_id,name,is_active) VALUES ($1,'B2',true) RETURNING id`,
        [ids.dealership],
      )
    )[0].id;
  }
  const expectExclusion = (p: Promise<unknown>, constraint: string) =>
    expect(p).rejects.toMatchObject({ code: '23P01', constraint });

  it('rejects overlapping bay segments', async () => {
    const a = await appt('1'.repeat(17), '08:00', '09:00');
    const b = await appt('2'.repeat(17), '08:30', '09:30');
    const t2 = await secondTech();
    await seg(a, ids.bay, ids.tech, '08:00', '09:00');
    await expectExclusion(
      seg(b, ids.bay, t2, '08:30', '09:30'),
      'appointment_services_bay_no_overlap',
    );
  });

  it('rejects overlapping technician segments', async () => {
    const a = await appt('1'.repeat(17), '08:00', '09:00');
    const b = await appt('2'.repeat(17), '08:30', '09:30');
    const b2 = await secondBay();
    await seg(a, ids.bay, ids.tech, '08:00', '09:00');
    await expectExclusion(
      seg(b, b2, ids.tech, '08:30', '09:30'),
      'appointment_services_technician_no_overlap',
    );
  });

  it('rejects overlapping vehicle appointments', async () => {
    await appt('1'.repeat(17), '08:00', '09:00');
    await expectExclusion(
      appt('1'.repeat(17), '08:30', '09:30'),
      'appointments_vehicle_no_overlap',
    );
  });

  it('allows back-to-back', async () => {
    const a = await appt('1'.repeat(17), '08:00', '09:00');
    const b = await appt('2'.repeat(17), '09:00', '10:00');
    await seg(a, ids.bay, ids.tech, '08:00', '09:00');
    await expect(
      seg(b, ids.bay, ids.tech, '09:00', '10:00'),
    ).resolves.toBeDefined();
  });

  it('cancelled rows do not block', async () => {
    const a = await appt('1'.repeat(17), '08:00', '09:00', 'CANCELLED');
    const b = await appt('2'.repeat(17), '08:30', '09:30');
    await seg(a, ids.bay, ids.tech, '08:00', '09:00', 'CANCELLED');
    await expect(
      seg(b, ids.bay, ids.tech, '08:30', '09:30'),
    ).resolves.toBeDefined();
  });

  it('migration reverts and re-applies', async () => {
    await ds.undoLastMigration();
    await expect(ds.runMigrations()).resolves.toHaveLength(1);
  });
});
