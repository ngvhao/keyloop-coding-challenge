import { MigrationInterface, QueryRunner } from 'typeorm';

const TS = `timestamptz NOT NULL DEFAULT now()`;

export class InitSchema1764547200000 implements MigrationInterface {
  name = 'InitSchema1764547200000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
    await q.query(`
CREATE TABLE dealerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar NOT NULL UNIQUE, name varchar NOT NULL, address varchar NOT NULL,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE dealership_opening_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  open_time time NOT NULL, close_time time NOT NULL,
  created_at ${TS}, updated_at ${TS},
  UNIQUE (dealership_id, day_of_week), CHECK (open_time < close_time));
CREATE TABLE skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar NOT NULL UNIQUE, name varchar NOT NULL,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE service_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar NOT NULL UNIQUE, name varchar NOT NULL,
  duration_minutes int NOT NULL CHECK (duration_minutes > 0),
  required_skill_id uuid NOT NULL REFERENCES skills(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE service_bays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id),
  name varchar NOT NULL, is_active boolean NOT NULL DEFAULT true,
  created_at ${TS}, updated_at ${TS},
  UNIQUE (dealership_id, name));
CREATE TABLE bay_service_types (
  bay_id uuid NOT NULL REFERENCES service_bays(id),
  service_type_id uuid NOT NULL REFERENCES service_types(id),
  created_at ${TS},
  PRIMARY KEY (bay_id, service_type_id));
CREATE TABLE technicians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id),
  full_name varchar NOT NULL, is_active boolean NOT NULL DEFAULT true,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE technician_skills (
  technician_id uuid NOT NULL REFERENCES technicians(id),
  skill_id uuid NOT NULL REFERENCES skills(id),
  created_at ${TS},
  PRIMARY KEY (technician_id, skill_id));
CREATE TABLE technician_working_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  technician_id uuid NOT NULL REFERENCES technicians(id),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time time NOT NULL, end_time time NOT NULL,
  created_at ${TS}, updated_at ${TS},
  UNIQUE (technician_id, day_of_week), CHECK (start_time < end_time));
CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name varchar NOT NULL, phone varchar NOT NULL, email varchar NOT NULL,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES customers(id),
  vin char(17) NOT NULL UNIQUE, plate_number varchar NOT NULL,
  make varchar NOT NULL, model varchar NOT NULL, year smallint NOT NULL,
  created_at ${TS}, updated_at ${TS});
CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  status varchar NOT NULL CHECK (status IN ('CONFIRMED','CANCELLED')),
  arrival_at timestamptz NOT NULL, estimated_completion_at timestamptz NOT NULL,
  idempotency_key varchar CONSTRAINT appointments_idempotency_key_key UNIQUE, notes text, cancelled_at timestamptz,
  created_at ${TS}, updated_at ${TS},
  CHECK (estimated_completion_at > arrival_at),
  CONSTRAINT appointments_vehicle_no_overlap EXCLUDE USING gist
    (vehicle_id WITH =, tstzrange(arrival_at, estimated_completion_at, '[)') WITH &&)
    WHERE (status = 'CONFIRMED'));
CREATE INDEX appointments_dealership_arrival_idx ON appointments (dealership_id, arrival_at);
CREATE INDEX appointments_vehicle_idx ON appointments (vehicle_id);
CREATE TABLE appointment_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  sequence smallint NOT NULL,
  service_type_id uuid NOT NULL REFERENCES service_types(id),
  bay_id uuid NOT NULL REFERENCES service_bays(id),
  technician_id uuid NOT NULL REFERENCES technicians(id),
  start_at timestamptz NOT NULL, end_at timestamptz NOT NULL,
  duration_minutes int NOT NULL,
  status varchar NOT NULL CHECK (status IN ('CONFIRMED','CANCELLED')),
  created_at ${TS}, updated_at ${TS},
  UNIQUE (appointment_id, sequence), CHECK (end_at > start_at),
  CONSTRAINT appointment_services_bay_no_overlap EXCLUDE USING gist
    (bay_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'CONFIRMED'),
  CONSTRAINT appointment_services_technician_no_overlap EXCLUDE USING gist
    (technician_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'CONFIRMED'));
`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE appointment_services, appointments, vehicles, customers,
      technician_working_hours, technician_skills, technicians, bay_service_types,
      service_bays, service_types, skills, dealership_opening_hours, dealerships`);
  }
}
