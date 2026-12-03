// PostgreSQL SQLSTATE codes the booking flow reacts to.
export const PG_ERROR = {
  UNIQUE_VIOLATION: '23505',
  EXCLUSION_VIOLATION: '23P01',
} as const;

// Constraint names from src/database/migrations/1764547200000-InitSchema.ts.
export const DB_CONSTRAINT = {
  VEHICLE_NO_OVERLAP: 'appointments_vehicle_no_overlap',
  IDEMPOTENCY_KEY_UNIQUE: 'appointments_idempotency_key_key',
} as const;
