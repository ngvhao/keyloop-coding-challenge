import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { config } from '../common/config';
import { Customer } from '../entities/customer.entity';
import { Dealership } from '../entities/dealership.entity';
import { DealershipOpeningHours } from '../entities/dealership-opening-hours.entity';
import { ServiceBay } from '../entities/service-bay.entity';
import { ServiceType } from '../entities/service-type.entity';
import { Technician } from '../entities/technician.entity';
import { TechnicianWorkingHours } from '../entities/technician-working-hours.entity';
import { Vehicle } from '../entities/vehicle.entity';
import { ScheduleInput } from '../services/scheduler';
import { dayWindow, Window, windowOn } from '../services/time';

export type ScheduleContext = Omit<ScheduleInput, 'arrivalAt'> & {
  serviceTypes: ServiceType[];
};

@Injectable()
export class SchedulingRepository {
  constructor(private readonly ds: DataSource) {}

  async lockDealership(em: EntityManager, dealershipId: string): Promise<void> {
    await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      dealershipId,
    ]);
  }

  /** Reference rows a booking needs; service types come back in request order, missing ones dropped. */
  async findBookingRefs(
    dealershipId: string,
    customerId: string,
    vehicleId: string,
    serviceTypeIds: string[],
  ) {
    const em = this.ds.manager;
    const [dealership, customer, vehicle, serviceTypes] = await Promise.all([
      em.findOneBy(Dealership, { id: dealershipId }),
      em.findOneBy(Customer, { id: customerId }),
      em.findOneBy(Vehicle, { id: vehicleId }),
      this.serviceTypes(em, serviceTypeIds),
    ]);
    return { dealership, customer, vehicle, serviceTypes };
  }

  async loadContext(
    em: EntityManager,
    dealershipId: string,
    day: { date: string; isoWeekday: number },
    serviceTypeIds: string[],
  ): Promise<ScheduleContext> {
    const zone = config.appTimezone;
    // Sequential: a transaction's EntityManager runs on one connection anyway.
    const hours = await em.findOneBy(DealershipOpeningHours, {
      dealershipId,
      dayOfWeek: day.isoWeekday,
    });
    const serviceTypes = await this.serviceTypes(em, serviceTypeIds);
    const bays = await em.find(ServiceBay, {
      where: { dealershipId },
      relations: { serviceTypes: true },
    });
    const technicians = await em.find(Technician, {
      where: { dealershipId },
      relations: { skills: true },
    });
    const techIds = technicians.map((t) => t.id);
    const bayIds = bays.map((b) => b.id);
    const shifts = await em.findBy(TechnicianWorkingHours, {
      technicianId: In(techIds),
      dayOfWeek: day.isoWeekday,
    });
    const range = dayWindow(day.date, zone);
    const busyRows: {
      bay_id: string;
      technician_id: string;
      start_at: Date;
      end_at: Date;
    }[] = await em.query(
      `SELECT bay_id, technician_id, start_at, end_at FROM appointment_services
       WHERE status = 'CONFIRMED'
         AND tstzrange(start_at, end_at, '[)') && tstzrange($1, $2, '[)')
         AND (bay_id = ANY($3) OR technician_id = ANY($4))`,
      [new Date(range.start), new Date(range.end), bayIds, techIds],
    );

    const busy = {
      bays: {} as Record<string, Window[]>,
      technicians: {} as Record<string, Window[]>,
    };
    for (const r of busyRows) {
      const w = { start: r.start_at.getTime(), end: r.end_at.getTime() };
      if (bayIds.includes(r.bay_id)) (busy.bays[r.bay_id] ??= []).push(w);
      if (techIds.includes(r.technician_id))
        (busy.technicians[r.technician_id] ??= []).push(w);
    }

    return {
      openingWindow: hours
        ? windowOn(day.date, hours.openTime, hours.closeTime, zone)
        : null,
      serviceTypes,
      services: serviceTypes.map((s) => ({
        serviceTypeId: s.id,
        durationMinutes: s.durationMinutes,
        requiredSkillId: s.requiredSkillId,
      })),
      bays: bays.map((b) => ({
        id: b.id,
        name: b.name,
        isActive: b.isActive,
        serviceTypeIds: b.serviceTypes.map((s) => s.id),
      })),
      technicians: technicians.map((t) => {
        const shift = shifts.find((s) => s.technicianId === t.id);
        return {
          id: t.id,
          fullName: t.fullName,
          isActive: t.isActive,
          skillIds: t.skills.map((s) => s.id),
          shift: shift
            ? windowOn(day.date, shift.startTime, shift.endTime, zone)
            : null,
        };
      }),
      busy,
    };
  }

  private async serviceTypes(em: EntityManager, ids: string[]) {
    const rows = await em.findBy(ServiceType, { id: In(ids) });
    return ids.flatMap((id) => rows.filter((r) => r.id === id));
  }
}
