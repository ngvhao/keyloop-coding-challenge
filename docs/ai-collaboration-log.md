# AI Collaboration Log

Decisions from the design session. "AI proposed" is the assistant's suggestion. "Author decided" is the human author's choice.

| Date | AI proposed | Author decided | Why |
|------|-------------|----------------|-----|
| 2026-12-01 | Use a Redis lock to prevent double-booking. | Rejected. Use a PostgreSQL `EXCLUDE` constraint instead. | The database enforces the rule atomically. It adds no extra infrastructure and cannot drift from the data. |
| 2026-12-01 | Model the system as multi-tenant. | Multi-site (several dealership sites), not multi-tenant. | The challenge needs several sites. Tenant isolation would add complexity with no requirement behind it. |
| 2026-12-01 | Add a capability layer between bays and service types. | Map bays to service types directly. | The direct mapping is enough for the requirements and is simpler to query and explain. |
| 2026-12-01 | Offer options for appointments that include several services. | Option (b): one appointment split into multiple service segments, each with its own bay and technician. | Segments let each service use the correct bay and technician and keep the no-overlap constraints per resource. |
| 2026-12-01 | Let the customer choose the technician. | The customer does not choose. The scheduler assigns a technician. | Customers do not know technician skills or shifts. The scheduler has the data to pick a valid one. |
| 2026-12-01 | Model working hours as a weekly hours template. | Weekly hours template per site and per technician. | A weekly template covers regular hours without storing every day. |
| 2026-12-01 | Assumed PostgreSQL `timestamptz` keeps the original offset. The author questioned this and the AI corrected itself, verifying against the PostgreSQL docs. | `timestamptz` stores an instant only. The API formats output in the app time zone. | The original offset is not stored. Output formatting must be explicit. |
| 2026-12-01 | Hand-rolled `+7` arithmetic for Vietnam time. | Author corrected this and chose Luxon with an explicit `APP_TIMEZONE`. | Hard-coded offsets break when the deployment time zone differs. Luxon with a named zone does not depend on the host. |
| 2026-12-01 | Organise folders with DDD names (`domain/`, `application/`, `infrastructure/`). | Plain layers: `controllers`, `services`, `repositories`, `entities`, `dto`. | The project is small. Plain layers are easier to read and navigate. |
| 2026-12-01 | Write a new response interceptor and exception filter. | Reuse the author's own `ResponseInterceptor` and `HttpExceptionFilter` with four changes. | The author's code already fits the envelope. Four targeted changes avoid rewriting working code. |
| 2026-12-01 | Keep the old `LoggerInterceptor`. | Use `nestjs-pino` instead. | It gives single-line JSON logs, request IDs and body redaction without custom code. |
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
