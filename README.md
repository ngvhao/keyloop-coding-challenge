# Unified Service Scheduler

Backend for booking dealership service appointments (Keyloop assessment, Scenario A). A customer picks a vehicle, a dealership, an ordered list of services and an arrival time. The system assigns a bay and a qualified technician to every service and stores a confirmed appointment. It never double-books a bay, technician or vehicle, even under concurrent requests.

Stack: Node.js 24, NestJS 11, TypeORM, PostgreSQL 17, Luxon, Jest, Docker Compose.

## Prerequisites

- Docker (Compose v2). Required to run the stack and the integration/e2e tests (Testcontainers).
- Node.js 24 and npm, only for local development and tests.

## Run with Docker

```bash
docker compose up --build
```

This starts PostgreSQL and the API on `http://localhost:3000`. On start the API container runs the migrations, loads the seed data (idempotent) and then serves requests.

- Swagger UI: http://localhost:3000/docs (JSON: `/docs-json`)
- Health: http://localhost:3000/health
- Metrics: http://localhost:3000/metrics
- Stop and drop data: `docker compose down -v`

## Local development

```bash
npm ci
docker compose up -d db
npm run seed   # runs the migrations first, then upserts the seed data
npm run start:dev
```

Configuration is by environment variables, all optional:

| Variable | Default |
|---|---|
| `DATABASE_URL` | `postgres://scheduler:scheduler@localhost:5432/scheduler` |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` |
| `PORT` | `3000` |
| `LOG_LEVEL` | `info` |

## Tests

```bash
npm test            # unit tests, no Docker needed
npm run test:int    # integration + e2e against real PostgreSQL (Testcontainers, needs Docker)
npm run test:all    # both
npm run lint        # check only; `npm run lint:fix` applies fixes
```

The concurrency e2e test fires 20 parallel bookings for one bay and technician and asserts exactly 9 succeed, 11 get `NO_CAPACITY`, and no two confirmed segments overlap.

## API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/appointments` | Book. Optional `Idempotency-Key` header. `201` new, `200` replay. |
| `GET` | `/appointments/{id}` | Fetch one appointment with its segments. |
| `GET` | `/appointments?dealershipId=&date=YYYY-MM-DD` | List a dealership's appointments for a local day. |
| `POST` | `/appointments/{id}/cancel` | Cancel (idempotent). |
| `GET` | `/health` | Liveness and DB check. |
| `GET` | `/metrics` | Prometheus metrics (plain text, not wrapped). |

Timestamps in requests must carry an offset (`Z` or `+07:00`), otherwise `400 VALIDATION_ERROR`. Responses use `+07:00`. Successes and errors use a fixed envelope with a machine-readable `code` on errors (`NO_CAPACITY`, `VEHICLE_ALREADY_BOOKED`, `DEALERSHIP_CLOSED`, ...); see the design document.

- Runnable cURL walk-through using the seeded IDs: [`docs/curl-examples.sh`](docs/curl-examples.sh) (`bash docs/curl-examples.sh` against a running stack). Its dates are fixed in 2027 for reproducibility; once they are in the past, edit them to a future Monday/Tuesday.
- OpenAPI spec: [`openapi.json`](openapi.json). Regenerate with `npm run openapi`. This boots the app, so the database must be up (`docker compose up -d db`).

## Design decisions

Full detail in [`docs/system-design.md`](docs/system-design.md). In short:

- No double-booking is guaranteed by PostgreSQL `EXCLUDE USING gist` constraints on bay, technician and vehicle time ranges, not by application locks. A per-dealership advisory lock only reduces contention. `23P01` violations are retried (3 attempts in total) and then become `409 CONCURRENT_CONFLICT`.
- The scheduler is a pure function. Services keep the customer's order and each is placed at the earliest slot with a free bay and a qualified technician inside their shift, all before closing time on the arrival day.
- One appointment has one segment per service, each with its own bay, technician and time range.
- One time zone (`Asia/Ho_Chi_Minh`), handled with Luxon and an explicit zone, never the host zone.
- Plain layers: controllers, services, repositories, entities, DTOs. Schema only through hand-written migrations.

Not built (listed as extensions in the design document): authentication, master-data CRUD, rescheduling, time off and holidays, multi-tenancy, OpenTelemetry tracing.

## AI Collaboration Narrative

<!-- author: review and rewrite in your own words -->

The author used Claude Code (Claude) throughout. The raw record is [`docs/ai-collaboration-log.md`](docs/ai-collaboration-log.md).

**Strategy.** The work had two phases. A design session produced a written spec, which the author approved. A plan was then written from the spec, and AI subagents implemented one task at a time. The author made the product and architecture decisions and the AI proposed options.

**Where the author overrode or corrected the AI.** Examples from the log:

- The AI proposed a Redis lock against double-booking. The author rejected it in favour of PostgreSQL `EXCLUDE` constraints, which enforce the rule atomically with no extra infrastructure.
- The AI assumed `timestamptz` keeps the original offset. The author questioned it and the AI corrected itself against the PostgreSQL docs: it stores an instant only, so output is formatted explicitly.
- The AI hand-rolled `+7` arithmetic. The author chose Luxon with an explicit `APP_TIMEZONE`.
- The AI suggested DDD folder names, a new interceptor and filter, and keeping the old logging interceptor. The author chose plain layers, reuse of the author's own `ResponseInterceptor` and `HttpExceptionFilter` with four changes, and `nestjs-pino`.
- The author decided that the customer never chooses the technician, that bays map directly to service types, that multi-service appointments are split into segments, and that the system is multi-site but not multi-tenant.

**Verification.** A separate AI reviewer checked each task's diff before the next task started. Reviews found real defects, each fixed with a test: a technician with no shift produced `422 SERVICE_NOT_OFFERED` instead of `409 NO_CAPACITY`. An impossible date (`2027-13-45`) in the list query returned `500`. The retry loop, outcome metrics, outcome log line and `/health` 503 path were untested. The concurrency guarantee is checked by an e2e test that fires 20 parallel bookings and uses a SQL self-join to confirm that no confirmed segments overlap.

**Quality gates.** The gate is `npm run lint && npm run build && npm run test:all`, plus the per-task AI review. Unit tests cover the pure scheduler and time helpers. Integration tests run the real migrations and constraints on PostgreSQL through Testcontainers. E2E tests cover the HTTP contract, idempotency, validation and concurrency. Tooling note: Nest CLI 12 switched to vitest and ESM, so Nest 11 was pinned to keep the planned Jest setup.
