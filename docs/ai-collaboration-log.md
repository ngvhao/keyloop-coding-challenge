# AI Collaboration Log

Decisions from the design session. "AI proposed" is the assistant's suggestion. "Author decided" is the human author's choice.

| Date | AI proposed | Author decided | Why |
|------|-------------|----------------|-----|
| 2026-12-01 | The author asked whether double-booking should be guarded in the database or in the application with Redis. The AI compared both and recommended PostgreSQL `EXCLUDE` constraints (Redis locks can expire mid-transaction, be lost on failover, and do not cover other write paths). | Database `EXCLUDE` constraints as the guarantee; Redis rejected and documented. | The database enforces the rule atomically for every write path and every app instance. |
| 2026-12-01 | The author asked whether the design was multi-tenant or multi-site. The AI explained the difference and recommended multi-site, with multi-tenancy documented as an extension. | Multi-site, single tenant. | Without authentication, a tenant id would be decoration only; adding it later is a mechanical migration. |
| 2026-12-01 | The AI proposed a capability (equipment) layer between bays and service types. | The author defined a bay as a work area offering specific services, so bays map directly to service types. | Simpler to query, seed and explain; a capability layer can be added later as a local change. |
| 2026-12-01 | The AI proposed one service per appointment, following the brief literally. | Rejected for UX: one appointment can hold several services. The author then chose option (b): one segment per service, each with its own bay, technician and time. | Each service gets the right bay and technician, and the no-overlap constraints stay per resource. |
| 2026-12-01 | The author first described the customer choosing arrival time, services and technician; the AI asked whether a chosen technician is a hard or soft constraint. | The customer only chooses arrival time and services; the system assigns technicians and start times. | Customers do not know technician skills or shifts; the scheduler has the data to pick a valid one. |
| 2026-12-01 | The AI proposed a weekly hours template (vs per-date shifts or no shifts). | Accepted; technician time off documented as a future schema extension. | A weekly template covers regular hours without storing every day. |
| 2026-12-01 | The author held that PostgreSQL stores the time zone with `timestamptz`. The AI showed the official docs: the value is stored as an instant (UTC) and the input offset is not kept. | The author limited the system to one time zone (`Asia/Ho_Chi_Minh`); the API requires an offset on input and formats output as `+07:00`. | Output formatting must be explicit because the offset is not stored. |
| 2026-12-01 | The AI planned hand-rolled `+7` arithmetic for Vietnam time without a date library. | Author corrected this and chose Luxon with an explicit `APP_TIMEZONE`. | Hard-coded offsets break when the deployment time zone differs. Luxon with a named zone does not depend on the host. |
| 2026-12-01 | Organise folders with DDD names (`domain/`, `application/`, `infrastructure/`). | Plain layers: `controllers`, `services`, `repositories`, `entities`, `dto`. | The project is small. Plain layers are easier to read and navigate. |
| 2026-12-01 | The author required a response-envelope interceptor and a global exception filter, reusing their existing NestJS code. The AI proposed four changes (`success: true`, machine-readable `code`, `+07:00` timestamp, `/metrics` unwrapped). | Reuse with the four changes. | Keeps the author's proven convention and fixes its gaps. |
| 2026-12-01 | The author asked whether to reuse their own `LoggerInterceptor`. The AI recommended `nestjs-pino`: the old interceptor logged multi-line JSON (breaks log aggregation), logged request bodies (customer PII) and did not echo the request id. | `nestjs-pino`. | Single-line JSON logs, request ids and no bodies, without custom code. |
| 2026-12-01 | Group queries by use case into 2 repositories (`SchedulingRepository`, `AppointmentsRepository`), with some raw SQL. | After reviewing the finished branch, the author asked for one repository per entity, shared types in `src/types/`, and fewer raw queries. | Per-entity repositories make queries reusable and put each fix in one place. TypeORM QueryBuilder replaces raw SQL except the advisory lock and the health probe. |

## Implementation phase

The author approved the spec and the plan. AI subagents then implemented each task in turn, and a separate AI reviewer checked each task's diff before the next task started.

| Date | What happened | Outcome |
|------|---------------|---------|
| 2026-12-01 | Nest CLI 12 switched the scaffold to vitest and ESM. | The controller pinned Nest 11 to keep the planned Jest setup. |
| 2026-12-01 | Task 2 review: a technician with no shift that day produced `422 SERVICE_NOT_OFFERED` instead of `409 NO_CAPACITY`. | Fixed, with a regression test. |
| 2026-12-01 | Task 7 review: an impossible calendar date (`2027-13-45`) in `GET /appointments` returned `500`. | Fixed with a Luxon calendar-validity validator and an e2e test. |
| 2026-12-01 | Task 8 review: unit test output was noisy. The retry loop, the outcome metric labels, the outcome log line and the `/health` 503 path were untested. | Fixed with new unit and e2e tests. The retry test proves 3 attempts end in `CONCURRENT_CONFLICT`, and a vehicle constraint violation is not retried. |
| 2026-12-01 | Verification of the concurrency guarantee. | The concurrency e2e test fires 20 parallel bookings for one bay and technician. It asserts exactly 9 succeed (08:00 to 16:00), 11 get `NO_CAPACITY`, and a SQL self-join finds zero overlapping confirmed segments. |
| 2026-12-01 | Final whole-branch review found a blank `Idempotency-Key` returning `500` on the second booking, and the e2e suite using the real clock with fixed 2027 dates. | Fixed with tests; the e2e clock is pinned. |
| 2026-12-03 | The author asked for one column per line in entities and a shared base entity. | `AppBaseEntity` (id, createdAt, updatedAt) extended by all entities. |
| 2026-12-03 | The author noticed the layered-by-type structure (`src/controllers`, `src/services`, `src/repositories`, ...) was not idiomatic NestJS. | Restructured into NestJS feature modules (`src/modules/*`, `src/database`), keeping the controller / service / repository / entity / dto layers inside each module. Behaviour unchanged: the same unit, integration and e2e suites pass. |
