import { DataSource } from 'typeorm';
import { AppointmentRepository } from '../../src/modules/appointments/repositories/appointment.repository';
import { AppointmentSegmentRepository } from '../../src/modules/appointments/repositories/appointment-segment.repository';
import { CustomerRepository } from '../../src/modules/customers/repositories/customer.repository';
import { DealershipRepository } from '../../src/modules/dealerships/repositories/dealership.repository';
import { DealershipOpeningHoursRepository } from '../../src/modules/dealerships/repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from '../../src/modules/dealerships/repositories/service-bay.repository';
import { ServiceTypeRepository } from '../../src/modules/service-types/repositories/service-type.repository';
import { TechnicianRepository } from '../../src/modules/technicians/repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from '../../src/modules/technicians/repositories/technician-working-hours.repository';
import { VehicleRepository } from '../../src/modules/customers/repositories/vehicle.repository';
import { runSeed } from '../../src/database/seed/seed';
import { SEED } from '../../src/database/seed/seed-data';
import { dayWindow } from '../../src/shared/utils/time';
import { startDb } from './setup/pg';

const ZONE = 'Asia/Ho_Chi_Minh';
const DAY = '2027-03-01'; // Monday
const MISSING = '99999999-9999-4999-8999-999999999999';
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+07:00`);
const win = (from: string, to: string) => ({
  start: at(from).getTime(),
  end: at(to).getTime(),
});

describe('repositories', () => {
  let db: Awaited<ReturnType<typeof startDb>>;
  let ds: DataSource;

  beforeAll(async () => {
    db = await startDb();
    ds = db.dataSource;
    await runSeed(ds);
  });
  afterAll(async () => db?.stop());

  describe('DealershipRepository', () => {
    it('findById returns the row or null', async () => {
      const repo = new DealershipRepository(ds);
      expect((await repo.findById(SEED.dealerships.hanoi))?.code).toBe('HN');
      expect(await repo.findById(MISSING)).toBeNull();
    });

    it('lockForBooking takes a transaction-scoped advisory lock', async () => {
      const repo = new DealershipRepository(ds);
      const held = await ds.transaction(async (em) => {
        await repo.lockForBooking(SEED.dealerships.hanoi, em);
        const rows: { n: number }[] = await em.query(
          `SELECT count(*)::int n FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid()`,
        );
        return rows[0].n;
      });
      expect(held).toBe(1);
    });
  });

  describe('DealershipOpeningHoursRepository', () => {
    it('findForDay returns the day row, or null when closed', async () => {
      const repo = new DealershipOpeningHoursRepository(ds);
      const monday = await repo.findForDay(SEED.dealerships.hanoi, 1);
      expect(monday).toMatchObject({
        openTime: '08:00:00',
        closeTime: '17:30:00',
      });
      expect(await repo.findForDay(SEED.dealerships.hanoi, 7)).toBeNull();
    });
  });

  describe('ServiceTypeRepository', () => {
    it('findByIdsInOrder keeps request order and drops missing ids', async () => {
      const repo = new ServiceTypeRepository(ds);
      const rows = await repo.findByIdsInOrder([
        SEED.serviceTypes.alignment,
        MISSING,
        SEED.serviceTypes.oilChange,
      ]);
      expect(rows.map((r) => r.id)).toEqual([
        SEED.serviceTypes.alignment,
        SEED.serviceTypes.oilChange,
      ]);
    });
  });

  describe('ServiceBayRepository', () => {
    it('findByDealershipWithServiceTypes loads bays with their service types', async () => {
      const bays = await new ServiceBayRepository(
        ds,
      ).findByDealershipWithServiceTypes(SEED.dealerships.hanoi);
      expect(bays).toHaveLength(4);
      const align = bays.find((b) => b.id === SEED.bays.hanoiAlignment);
      expect(align?.serviceTypes.map((s) => s.id)).toEqual([
        SEED.serviceTypes.alignment,
      ]);
    });
  });

  describe('TechnicianRepository', () => {
    it('findByDealershipWithSkills loads technicians with their skills', async () => {
      const techs = await new TechnicianRepository(
        ds,
      ).findByDealershipWithSkills(SEED.dealerships.hanoi);
      expect(techs).toHaveLength(5);
      const ev = techs.find((t) => t.id === SEED.technicians.hanoiEvTech);
      expect(ev?.skills.map((s) => s.id).sort()).toEqual(
        [SEED.skills.maintenance, SEED.skills.evHighVoltage].sort(),
      );
    });
  });

  describe('TechnicianWorkingHoursRepository', () => {
    const repo = () => new TechnicianWorkingHoursRepository(ds);

    it('findForDay returns the shifts of the given technicians', async () => {
      const rows = await repo().findForDay(
        [SEED.technicians.hanoiShortShiftTech, SEED.technicians.hcmGeneralTech],
        1,
      );
      expect(rows).toHaveLength(2);
      expect(
        rows.find(
          (r) => r.technicianId === SEED.technicians.hanoiShortShiftTech,
        )?.endTime,
      ).toBe('12:00:00');
    });

    it('findForDay([]) returns [] without querying', async () => {
      const spy = jest.spyOn(ds.manager, 'getRepository');
      expect(await repo().findForDay([], 1)).toEqual([]);
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe('CustomerRepository and VehicleRepository', () => {
    it('findById returns the row or null', async () => {
      const customers = new CustomerRepository(ds);
      const vehicles = new VehicleRepository(ds);
      expect((await customers.findById(SEED.customers.nguyenVanAn))?.id).toBe(
        SEED.customers.nguyenVanAn,
      );
      expect(await customers.findById(MISSING)).toBeNull();
      expect((await vehicles.findById(SEED.vehicles.anSuv))?.customerId).toBe(
        SEED.customers.nguyenVanAn,
      );
      expect(await vehicles.findById(MISSING)).toBeNull();
    });
  });

  describe('AppointmentRepository and AppointmentSegmentRepository', () => {
    const appointments = () => new AppointmentRepository(ds);
    const segments = () => new AppointmentSegmentRepository(ds);
    const bay = SEED.bays.hanoiMaintenanceA;
    const tech = SEED.technicians.hanoiMaintenanceTech;

    const book = (key: string, vehicleId: string, from: string, to: string) =>
      ds.transaction(async (em) => {
        const a = await appointments().insert(
          {
            dealershipId: SEED.dealerships.hanoi,
            customerId: SEED.customers.nguyenVanAn,
            vehicleId,
            status: 'CONFIRMED',
            arrivalAt: at(from),
            estimatedCompletionAt: at(to),
            idempotencyKey: key,
            notes: null,
          },
          em,
        );
        a.segments = await segments().insertMany(
          a.id,
          [
            {
              sequence: 1,
              serviceTypeId: SEED.serviceTypes.oilChange,
              bayId: bay,
              technicianId: tech,
              startAt: at(from),
              endAt: at(to),
              durationMinutes: 30,
              status: 'CONFIRMED',
            },
          ],
          em,
        );
        return a;
      });

    let first: string;
    let second: string;

    beforeAll(async () => {
      first = (await book('repo-k1', SEED.vehicles.anSedan, '09:00', '09:30'))
        .id;
      second = (await book('repo-k2', SEED.vehicles.anSuv, '10:00', '10:30'))
        .id;
    });

    it('insert + insertMany store header and segments; findById loads them', async () => {
      const a = await appointments().findById(first);
      expect(a?.status).toBe('CONFIRMED');
      expect(a?.segments).toHaveLength(1);
      expect(a?.segments[0].bayId).toBe(bay);
      expect(await appointments().findById(MISSING)).toBeNull();
    });

    it('findByIdempotencyKey finds by key', async () => {
      expect((await appointments().findByIdempotencyKey('repo-k2'))?.id).toBe(
        second,
      );
      expect(await appointments().findByIdempotencyKey('nope')).toBeNull();
    });

    it('listForDay returns the day ordered by arrival', async () => {
      const rows = await appointments().listForDay(
        SEED.dealerships.hanoi,
        dayWindow(DAY, ZONE),
      );
      expect(rows.map((r) => r.id)).toEqual([first, second]);
      expect(rows[0].segments).toHaveLength(1);
      expect(
        await appointments().listForDay(
          SEED.dealerships.hcm,
          dayWindow(DAY, ZONE),
        ),
      ).toEqual([]);
    });

    it('findConfirmedOverlapping matches by bay or technician', async () => {
      const em = ds.manager;
      const byBay = await segments().findConfirmedOverlapping(
        [bay],
        [],
        win('09:00', '11:00'),
        em,
      );
      expect(byBay.map((s) => s.appointmentId).sort()).toEqual(
        [first, second].sort(),
      );
      const byTech = await segments().findConfirmedOverlapping(
        [],
        [tech],
        win('09:10', '09:20'),
        em,
      );
      expect(byTech.map((s) => s.appointmentId)).toEqual([first]);
      expect(
        await segments().findConfirmedOverlapping(
          [SEED.bays.hanoiEv],
          [SEED.technicians.hanoiEvTech],
          win('09:00', '11:00'),
          em,
        ),
      ).toEqual([]);
    });

    it('findConfirmedOverlapping excludes back-to-back segments ([) intervals)', async () => {
      const rows = await segments().findConfirmedOverlapping(
        [bay],
        [tech],
        win('09:30', '10:00'),
        ds.manager,
      );
      expect(rows).toEqual([]);
    });

    it('findConfirmedOverlapping returns [] for empty id arrays', async () => {
      expect(
        await segments().findConfirmedOverlapping(
          [],
          [],
          win('00:00', '23:59'),
          ds.manager,
        ),
      ).toEqual([]);
    });

    it('insertMany returns saved segments linked to the appointment', async () => {
      const a = await appointments().findById(first);
      expect(a?.segments[0]).toMatchObject({
        appointmentId: first,
        sequence: 1,
        technicianId: tech,
        status: 'CONFIRMED',
      });
      expect(a?.segments[0].id).toEqual(expect.any(String));
    });

    it('cancel + cancelByAppointment mark header and segments CANCELLED, and cancelled segments are no longer busy', async () => {
      const when = at('07:00');
      await ds.transaction(async (em) => {
        await appointments().cancel(second, when, em);
        await segments().cancelByAppointment(second, em);
      });
      const a = await appointments().findById(second);
      expect(a?.status).toBe('CANCELLED');
      expect(a?.cancelledAt?.getTime()).toBe(when.getTime());
      expect(a?.segments.map((s) => s.status)).toEqual(['CANCELLED']);
      const busy = await segments().findConfirmedOverlapping(
        [bay],
        [tech],
        win('09:00', '11:00'),
        ds.manager,
      );
      expect(busy.map((s) => s.appointmentId)).toEqual([first]);
    });
  });
});
