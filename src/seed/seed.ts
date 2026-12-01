import { DataSource } from 'typeorm';
import { SEED, seedRows } from './seed-data';

// Days 1-5 close at `weekdayEnd`, day 6 (Sat) at `satEnd`; Sunday has no row.
const week = (weekdayEnd: string, satEnd: string): [number, string][] => [
  ...[1, 2, 3, 4, 5].map((d): [number, string] => [d, weekdayEnd]),
  [6, satEnd],
];

export async function runSeed(ds: DataSource): Promise<void> {
  const qr = ds.createQueryRunner();
  const ins = async (table: string, rows: Record<string, unknown>[]) => {
    for (const row of rows) {
      const cols = Object.keys(row);
      const params = cols.map((_, i) => `$${i + 1}`).join(',');
      await qr.query(
        `INSERT INTO ${table} (${cols.join(',')}) VALUES (${params}) ON CONFLICT DO NOTHING`,
        Object.values(row),
      );
    }
  };
  await qr.connect();
  try {
    await qr.startTransaction();
    await ins('dealerships', seedRows.dealerships);
    await ins('skills', seedRows.skills);
    await ins('service_types', seedRows.service_types);
    await ins('service_bays', seedRows.service_bays);
    await ins(
      'bay_service_types',
      seedRows.bay_service_types.flatMap(([bay_id, types]) =>
        types.map((service_type_id) => ({ bay_id, service_type_id })),
      ),
    );
    await ins(
      'dealership_opening_hours',
      Object.values(SEED.dealerships).flatMap((dealership_id) =>
        week('17:30', '12:00').map(([day_of_week, close_time]) => ({
          dealership_id,
          day_of_week,
          open_time: '08:00',
          close_time,
        })),
      ),
    );
    await ins(
      'technicians',
      seedRows.technicians.map(([id, dealership_id, full_name, is_active]) => ({
        id,
        dealership_id,
        full_name,
        is_active,
      })),
    );
    await ins(
      'technician_skills',
      seedRows.technicians.flatMap(([technician_id, , , , skills]) =>
        skills.map((skill_id) => ({ technician_id, skill_id })),
      ),
    );
    await ins(
      'technician_working_hours',
      seedRows.technicians.flatMap(([technician_id, , , , , short]) =>
        (short ? week('12:00', '12:00') : week('17:30', '12:00')).map(
          ([day_of_week, end_time]) => ({
            technician_id,
            day_of_week,
            start_time: '08:00',
            end_time,
          }),
        ),
      ),
    );
    await ins('customers', seedRows.customers);
    await ins('vehicles', seedRows.vehicles);
    await qr.commitTransaction();
  } catch (e) {
    await qr.rollbackTransaction();
    throw e;
  } finally {
    await qr.release();
  }
}
