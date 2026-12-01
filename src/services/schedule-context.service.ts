import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { config } from '../common/config';
import { AppointmentSegmentRepository } from '../repositories/appointment-segment.repository';
import { DealershipOpeningHoursRepository } from '../repositories/dealership-opening-hours.repository';
import { ServiceBayRepository } from '../repositories/service-bay.repository';
import { ServiceTypeRepository } from '../repositories/service-type.repository';
import { TechnicianRepository } from '../repositories/technician.repository';
import { TechnicianWorkingHoursRepository } from '../repositories/technician-working-hours.repository';
import type { ScheduleContext } from '../types/appointment.types';
import type { LocalDay } from '../types/time.types';
import { buildScheduleContext } from './schedule-context.builder';
import { dayWindow } from './time';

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

  /** Rows the scheduler needs for one local day, read on the transaction's connection. */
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
