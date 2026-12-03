import { DataSource, DataSourceOptions } from 'typeorm';
import { Appointment } from '../modules/appointments/entities/appointment.entity';
import { AppointmentSegment } from '../modules/appointments/entities/appointment-segment.entity';
import { Customer } from '../modules/customers/entities/customer.entity';
import { Dealership } from '../modules/dealerships/entities/dealership.entity';
import { DealershipOpeningHours } from '../modules/dealerships/entities/dealership-opening-hours.entity';
import { ServiceBay } from '../modules/dealerships/entities/service-bay.entity';
import { ServiceType } from '../modules/service-types/entities/service-type.entity';
import { Skill } from '../modules/technicians/entities/skill.entity';
import { Technician } from '../modules/technicians/entities/technician.entity';
import { TechnicianWorkingHours } from '../modules/technicians/entities/technician-working-hours.entity';
import { Vehicle } from '../modules/customers/entities/vehicle.entity';
import { InitSchema1764547200000 } from './migrations/1764547200000-InitSchema';
import { config } from '../common/config';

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
