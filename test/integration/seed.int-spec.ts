import { DataSource } from 'typeorm';
import { runSeed, toPropertyRow } from '../../src/database/seed/seed';
import { SEED } from '../../src/database/seed/seed-data';
import { startDb, truncateAll } from './setup/pg';

describe('seed', () => {
  let db: Awaited<ReturnType<typeof startDb>>;
  let ds: DataSource;
  const count = async (table: string) =>
    Number(
      (await ds.query<{ c: string }[]>(`SELECT count(*) c FROM ${table}`))[0].c,
    );

  beforeAll(async () => {
    db = await startDb();
    ds = db.dataSource;
    await truncateAll(ds);
  });
  afterAll(async () => db?.stop());

  it('maps seed columns to entity properties and rejects unknown columns', () => {
    const customers = ds.getMetadata('customers');
    expect(toPropertyRow(customers, { full_name: 'X' })).toEqual({
      fullName: 'X',
    });
    expect(() => toPropertyRow(customers, { full_nmae: 'X' })).toThrow(
      'Seed: customers.full_nmae has no entity column',
    );
    const junction = ds.getMetadata('bay_service_types');
    expect(toPropertyRow(junction, { bay_id: 'b' })).toEqual({ bay_id: 'b' });
  });

  it('is idempotent and satisfies scheduler fixtures', async () => {
    await runSeed(ds);
    await runSeed(ds);
    expect(await count('dealerships')).toBe(2);
    expect(await count('service_types')).toBe(5);
    expect(await count('dealership_opening_hours')).toBe(12);

    const v: { id: string; customer_id: string }[] = await ds.query(
      `SELECT id, customer_id FROM vehicles`,
    );
    expect(v).toHaveLength(4);
    expect(v.find((r) => r.id === SEED.vehicles.anSuv)?.customer_id).toBe(
      SEED.customers.nguyenVanAn,
    );

    const alignBays = await ds.query<unknown[]>(
      `SELECT bay_id FROM bay_service_types b JOIN service_bays sb ON sb.id = b.bay_id
       WHERE b.service_type_id = $1 AND sb.dealership_id = $2`,
      [SEED.serviceTypes.alignment, SEED.dealerships.hanoi],
    );
    expect(alignBays).toEqual([{ bay_id: SEED.bays.hanoiAlignment }]);

    const alignTechs = await ds.query<unknown[]>(
      `SELECT t.id, w.end_time FROM technicians t
       JOIN technician_skills ts ON ts.technician_id = t.id AND ts.skill_id = $1
       JOIN technician_working_hours w ON w.technician_id = t.id AND w.day_of_week = 1
       WHERE t.is_active AND t.dealership_id = $2`,
      [SEED.skills.alignment, SEED.dealerships.hanoi],
    );
    expect(alignTechs).toEqual([
      { id: SEED.technicians.hanoiAlignmentTech, end_time: '17:30:00' },
    ]);
  });
});
