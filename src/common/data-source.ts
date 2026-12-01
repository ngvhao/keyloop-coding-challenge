import { DataSource, DataSourceOptions } from 'typeorm';
import { Appointment } from '../entities/appointment.entity';
import { AppointmentSegment } from '../entities/appointment-segment.entity';
import { Customer } from '../entities/customer.entity';
import { Dealership } from '../entities/dealership.entity';
import { DealershipOpeningHours } from '../entities/dealership-opening-hours.entity';
import { ServiceBay } from '../entities/service-bay.entity';
import { ServiceType } from '../entities/service-type.entity';
import { Skill } from '../entities/skill.entity';
import { Technician } from '../entities/technician.entity';
import { TechnicianWorkingHours } from '../entities/technician-working-hours.entity';
import { Vehicle } from '../entities/vehicle.entity';
import { InitSchema1764547200000 } from '../migrations/1764547200000-InitSchema';
import { config } from './config';

export const entities = [
  Dealership,
  DealershipOpeningHours,
  Skill,
  ServiceType,
  ServiceBay,
  Technician,
  TechnicianWorkingHours,
  Customer,
  Vehicle,
  Appointment,
  AppointmentSegment,
];

export function dataSourceOptions(
  url: string = config.databaseUrl,
): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities,
    migrations: [InitSchema1764547200000],
    synchronize: false,
    extra: { options: `-c TimeZone=${config.appTimezone}` },
  };
}

export default new DataSource(dataSourceOptions());
