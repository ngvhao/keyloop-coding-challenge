import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { config } from '../../common/config';
import { AppointmentSegmentRepository } from './repositories/appointment-segment.repository';
import { DealershipOpeningHoursRepository } from '../dealerships/repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from '../dealerships/repositories/service-bay.repository';
import { ServiceTypeRepository } from '../service-types/repositories/service-type.repository';
import { TechnicianRepository } from '../technicians/repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from '../technicians/repositories/technician-working-hours.repository';
import type { ScheduleContext } from '../../shared/types/appointment.types';
import type { LocalDay } from '../../shared/types/time.types';
import { buildScheduleContext } from '../scheduling/schedule-context.builder';
import { dayWindow } from '../../shared/utils/time';

/** Reads the data the scheduler needs for a booking day from the per-entity repositories. */
@Injectable()
export class ScheduleContextService {
  private readonly zone = config.appTimezone;

  constructor(
    private readonly openingHours: DealershipOpeningHoursRepository,
    private readonly serviceTypes: ServiceTypeRepository,
    private readonly bays: ServiceBayRepository,
    private readonly technicians: TechnicianRepository,
    private readonly workingHours: TechnicianWorkingHoursRepository,
    private readonly segments: AppointmentSegmentRepository,
  ) {}

  /**
   * Loads everything the scheduler needs for one dealership and one local day, on the caller's
   * transaction connection.
   * @param em Transaction entity manager (reads run after the dealership lock is held).
   * @param dealershipId Dealership id.
   * @param day Local date and ISO weekday of the arrival.
   * @param serviceTypeIds Requested service type ids, in customer order.
   * @returns Scheduler input without `arrivalAt`.
   */
  async load(
    em: EntityManager,
    dealershipId: string,
    day: LocalDay,
    serviceTypeIds: string[],
  ): Promise<ScheduleContext> {
    // Sequential: a transaction's EntityManager runs on one connection anyway.
    const openingHours = await this.openingHours.findForDay(
      dealershipId,
      day.isoWeekday,
      em,
    );
    const serviceTypes = await this.serviceTypes.findByIdsInOrder(
      serviceTypeIds,
      em,
    );
    const bays = await this.bays.findByDealershipWithServiceTypes(
      dealershipId,
      em,
    );
    const technicians = await this.technicians.findByDealershipWithSkills(
      dealershipId,
      em,
    );
    const techIds = technicians.map((t) => t.id);
    const shifts = await this.workingHours.findForDay(
      techIds,
      day.isoWeekday,
      em,
    );
    const busySegments = await this.segments.findConfirmedOverlapping(
      bays.map((b) => b.id),
      techIds,
      dayWindow(day.date, this.zone),
      em,
    );
    return buildScheduleContext({
      day,
      openingHours,
      serviceTypes,
      bays,
      technicians,
      shifts,
      busySegments,
      zone: this.zone,
    });
  }
}
