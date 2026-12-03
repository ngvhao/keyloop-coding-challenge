# Unified Service Scheduler

Backend for booking dealership service appointments — Keyloop technical assessment, **Scenario A**.

A customer chooses a dealership, a vehicle, an ordered list of services and an arrival time. The system assigns a service bay and a qualified technician to every service, schedules them one after another, and stores a confirmed appointment. It never double-books a bay, a technician or a vehicle, even under concurrent requests from several app instances.

I implemented the **backend**. The client side is stubbed with an OpenAPI spec, Swagger UI and a cURL walk-through.

**Stack:** Node.js 24 · TypeScript (strict) · NestJS 11 · TypeORM · PostgreSQL 17 · Luxon · Jest + Testcontainers · Docker Compose

| Deliverable | Where |
|---|---|
| System Design Document | [`docs/system-design.md`](docs/system-design.md) |
| API contract | [`openapi.json`](openapi.json), Swagger UI at `/docs` |
| cURL examples | [`docs/curl-examples.sh`](docs/curl-examples.sh) |
| AI collaboration record | [`docs/ai-collaboration-log.md`](docs/ai-collaboration-log.md) |

---

## Quick start (Docker)

```bash
docker compose up --build
```

This starts PostgreSQL and the API on `http://localhost:3000`. On start the API runs the migrations, loads the seed data (idempotent) and serves requests.

| URL | What |
|---|---|
| http://localhost:3000/docs | Swagger UI (`/docs-json` for the raw spec) |
| http://localhost:3000/health | Liveness + DB check |
| http://localhost:3000/metrics | Prometheus metrics |

Try it with the seeded data:

```bash
bash docs/curl-examples.sh
```

Stop and drop the data: `docker compose down -v`.

## Local development

Requires Node.js 24, npm and Docker.

```bash
npm ci
docker compose up -d db      # PostgreSQL only
npm run seed                 # runs migrations, then upserts seed data
npm run start:dev
```

Configuration (all optional):

| Variable | Default |
|---|---|
| `DATABASE_URL` | `postgres://scheduler:scheduler@localhost:5432/scheduler` |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` |
| `PORT` | `3000` |
| `LOG_LEVEL` | `info` |
| `NODE_ENV` | unset = `development`: colored logs via `pino-pretty`. Docker uses `production`: one-line JSON logs. Both log request bodies with sensitive fields (`notes`, `authorization`) masked. |

Other scripts: `npm run build`, `npm run migration:run`, `npm run migration:revert`, `npm run openapi` (regenerates `openapi.json`; needs the database up).

## Tests

```bash
npm test            # unit tests (38), no Docker needed
npm run test:int    # integration + e2e (55) on real PostgreSQL via Testcontainers — needs Docker
npm run test:all    # both
npm run lint        # check only; npm run lint:fix applies fixes
```

| Level | What it proves |
|---|---|
| Unit | Pure scheduler (waiting, shifts, closing time, tie-break, no-capacity), time helpers give identical results under `TZ=UTC`, `Asia/Ho_Chi_Minh` and `America/New_York`, schedule-context builder, retry loop (3 attempts → `CONCURRENT_CONFLICT`, vehicle conflict not retried), response envelope and error mapping, health 503 |
| Integration | Real migrations; `EXCLUDE` constraints reject overlapping bay / technician / vehicle bookings, allow back-to-back and ignore cancelled rows; every repository method; idempotent seed; booking service rules (past arrival, ownership, closed day, inactive service, idempotency, cancel + rebook) |
| E2E | HTTP contract, validation (missing offset, impossible dates, malformed UUIDs), idempotency replay, metrics and request id, and a **concurrency test**: 20 parallel bookings for one bay and one technician → exactly 9 succeed (08:00…16:00), 11 get `409 NO_CAPACITY`, and a SQL self-join finds zero overlapping confirmed segments |

## API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/appointments` | Book. Optional `Idempotency-Key` header. `201` new, `200` replay. |
| `GET` | `/appointments/{id}` | One appointment with its segments. |
| `GET` | `/appointments?dealershipId=&date=YYYY-MM-DD` | A dealership's appointments for a local day. |
| `POST` | `/appointments/{id}/cancel` | Cancel (idempotent); frees the bay and technician. |
| `GET` | `/health` | Liveness and DB check. |
| `GET` | `/metrics` | Prometheus metrics (plain text). |

Booking request:

```json
{
  "dealershipId": "…",
  "customerId": "…",
  "vehicleId": "…",
  "serviceTypeIds": ["<oil change>", "<wheel alignment>"],
  "arrivalAt": "2027-03-01T08:00:00+07:00"
}
```

The response lists one segment per service, each with its bay, technician, `startAt` and `endAt`, plus `estimatedCompletionAt`.

- Timestamps must carry an offset (`Z` or `+07:00`), otherwise `400 VALIDATION_ERROR`. Responses use `+07:00`.
- Every response uses one envelope: `{ success, statusCode, message, data, timestamp }`, and errors carry a machine-readable `code`:

| HTTP | `code` |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 404 | `NOT_FOUND` |
| 409 | `NO_CAPACITY`, `VEHICLE_ALREADY_BOOKED`, `CONCURRENT_CONFLICT` |
| 422 | `ARRIVAL_IN_PAST`, `VEHICLE_NOT_OWNED`, `DEALERSHIP_CLOSED`, `SERVICE_NOT_OFFERED`, `APPOINTMENT_STARTED` |

The cURL script uses fixed dates in 2027 so its output is reproducible; once they are in the past, move them to a future Monday/Tuesday.

## Design in short

Full detail, diagrams and trade-offs: [`docs/system-design.md`](docs/system-design.md).

- **No double-booking is a database guarantee.** PostgreSQL `EXCLUDE USING gist` constraints on `tstzrange(start, end, '[)')` per bay, per technician and per vehicle. A per-dealership advisory lock only reduces contention; a `23P01` violation is retried (3 attempts in total) and then becomes `409 CONCURRENT_CONFLICT`. I chose this over a Redis lock: a lock can expire mid-transaction or be lost on failover, and it does not protect other write paths.
- **Multi-service appointments are split into segments.** Each service gets its own bay, technician and time range. Services run in the customer's order; each starts at the earliest time a suitable bay and a skilled, on-shift technician are both free, so the vehicle may wait between services. Everything must finish before closing on the arrival day.
- **The scheduler is a pure function** (no I/O), so the core rules are unit-tested without a database.
- **One time zone** (`Asia/Ho_Chi_Minh`), handled with Luxon and an explicit zone, so behaviour does not depend on the server's time zone.
- **Multi-site, single tenant.** Bays, technicians and appointments belong to a dealership.

Not built (listed as extensions in the design document): authentication, master-data CRUD, rescheduling, technician time off and holidays, multi-tenancy, multiple time zones, OpenTelemetry tracing.

### Project structure

NestJS feature modules, layered inside each module: `controller → service → repository → database`.

```
src/
  app.module.ts     logger, TypeORM, and the feature modules below
  modules/
    appointments/   AppointmentsService (transaction, lock, retry, idempotency), ScheduleContextService,
                    controller, dto/, entities/, repositories/
    scheduling/     plain TypeScript, not a Nest module: scheduler.ts (pure), schedule-context.builder.ts
    dealerships/    dealership, opening hours, service bay (entities/, repositories/)
    technicians/    technician, working hours, skill (entities/, repositories/)
    service-types/  service type (entities/, repositories/)
    customers/      customer, vehicle (entities/, repositories/)
    health/         GET /health
    metrics/        GET /metrics, MetricsService
  database/
    data-source.ts  TypeORM data source (explicit entity and migration lists)
    migrations/     hand-written SQL (btree_gist, EXCLUDE constraints)
    seed/           deterministic seed data with fixed UUIDs
  common/           config, envelope interceptor, exception filter, errors, clock
    base/           AppBaseEntity (id, createdAt, updatedAt) and BaseRepository
  shared/
    types/          shared types and interfaces
    constants/      shared constants (booking rules, PostgreSQL error codes and constraint names, routes, time)
    utils/          time.ts (Luxon helpers)
test/
  unit/  integration/  e2e/
```

Raw SQL is used in two places only, because TypeORM has no API for them: the advisory lock and the health probe (`SELECT 1`).

---

## AI Collaboration Narrative

I used **Claude Code** as my engineering partner for the whole assessment — design, implementation, review and documentation. My rule was: the AI proposes and argues, I decide, and nothing is accepted without evidence (a test, a doc reference or a running system). The decision record is in [`docs/ai-collaboration-log.md`](docs/ai-collaboration-log.md).

### Strategy: design before code

I did not let the AI write code until the design was settled and written down.

1. **Requirements first.** I asked the AI to analyse what each entity means in the business before any table or column was designed, to avoid schema rework later.
2. **One decision at a time.** For each open question the AI laid out 2–3 options with trade-offs and a recommendation; I chose. The result was an approved written spec (the basis of [`docs/system-design.md`](docs/system-design.md)) and a task-by-task plan with exact interfaces and tests.
3. **Execution by subagents with review gates.** Each plan task was implemented by a fresh AI subagent with TDD, then checked by a separate AI reviewer against the spec before the next task could start. A final whole-branch review ran on the most capable model.

### Where I steered or corrected the AI

- **Concurrency.** I raised the question an interviewer would ask: guard double-booking in the database or in the application (e.g. Redis)? We compared the options and I chose database `EXCLUDE` constraints as the guarantee, with Redis rejected and documented.
- **Scope of tenancy.** I asked whether the design was multi-tenant or multi-site; I chose multi-site and kept multi-tenancy as a documented extension.
- **Domain model.** I defined a bay as a work area that offers specific services, which removed a capability layer the AI had proposed. The AI's first proposal was one service per appointment (following the brief literally); I rejected it for UX reasons, and chose to split appointments into per-service segments.
- **User flow.** I decided the customer only picks the arrival time and the services; the system assigns technicians and times. This changed the scheduler from "start exactly at the requested time" to "earliest feasible start after arrival, with waiting".
- **Time handling.** I limited the system to one time zone (Vietnam). When the AI planned hand-rolled `+7` arithmetic, I pushed back because a deployed server may run in UTC; we switched to Luxon with an explicit zone and added a test that runs the helpers under three host time zones. I also challenged the AI on how PostgreSQL `timestamptz` stores time zones; it showed me the official docs (the instant is stored, the offset is not), which is why output formatting is explicit.
- **Code conventions.** I rejected DDD-style folder names for plain layers, required my own `ResponseInterceptor` and global exception filter to be reused, and asked for `created_at`/`updated_at` on every table.
- **Post-implementation review.** Reading the finished code, I asked for one repository per entity (the AI had grouped queries into two use-case repositories), shared types and constants in `src/shared/`, TypeORM QueryBuilder instead of raw SQL where possible, one column per line in entities, and a shared `AppBaseEntity`.

### How I verified the AI's output

- **Tests as the contract.** Every task started with failing tests taken from the plan; the business rules are pinned by 93 tests across unit, integration (real PostgreSQL) and e2e levels.
- **Independent review per task.** The reviewers found real defects, each fixed with a regression test:
  - a technician with no shift that day returned `422 SERVICE_NOT_OFFERED` instead of `409 NO_CAPACITY`;
  - an impossible date (`2027-13-45`) in the list query returned `500` instead of `400`;
  - a blank `Idempotency-Key` header made the second booking fail with `500`;
  - the e2e suite used the real clock with fixed 2027 dates, so it would have started failing on 2027-03-01;
  - the retry loop, outcome metrics and the health `503` path had no tests.
- **Proof of the core guarantee.** The concurrency test fires 20 parallel requests at one bay and one technician and checks the database itself (SQL self-join) for overlapping bookings — not only the HTTP status codes.
- **Running system.** The Docker stack was brought up and exercised with the cURL walk-through; the container runs as a non-root user.

### Ensuring final quality

The quality gate is `npm run lint && npm run build && npm run test:all`, run after every task and after every fix. I kept the API contract (`openapi.json`) generated from the code, so it cannot drift from the implementation.
