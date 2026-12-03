# System Design Document: Unified Service Scheduler

Scenario A of the Keyloop coding challenge. The backend is fully implemented. The client side is stubbed by the OpenAPI spec (`openapi.json`) and cURL examples (`docs/curl-examples.sh`).

## 1. Problem and scope

A customer brings a vehicle to a dealership workshop at a chosen arrival time for one or more services. The system finds, for every service, a service bay able to do it and a qualified technician for its whole duration, and records a confirmed appointment. The customer never picks a technician.

In scope: book, fetch, list by day and cancel appointments; no double-booking of a bay, technician or vehicle, including under concurrent requests and several app instances; tests that prove the rules.

Out of scope (see section 10): authentication, master-data CRUD, frontend, rescheduling, holidays and time off, multi-tenancy, multiple time zones, notifications, pricing.

## 2. Architecture

```mermaid
flowchart LR
    Client[Client / curl / Swagger UI] -->|HTTP JSON| API
    subgraph API[NestJS API]
        direction LR
        C[Controllers<br/>validation, envelope] --> S[Services<br/>AppointmentsService + pure Scheduler]
        S --> R[Repositories<br/>TypeORM]
    end
    R -->|SQL, EXCLUDE constraints| DB[(PostgreSQL 17)]
    Prom[Prometheus] -->|scrape /metrics| API
    API -->|single-line JSON logs| Stdout[stdout]
```

NestJS feature modules, not DDD. Each module keeps the classic layers inside: `controller -> service -> repository -> DB`.

| Module | Folder | Responsibility |
|---|---|---|
| Appointments | `src/modules/appointments` | Controller (HTTP routes, DTO validation, status codes). `AppointmentsService` (transaction, advisory lock, retry, idempotency, cancel). `ScheduleContextService` loads the rows for one booking day. `dto/`: request and response shapes, class-validator rules, OpenAPI annotations. Appointment and segment entities and repositories. Provides `CLOCK`. |
| Scheduling | `src/modules/scheduling` | Plain TypeScript, not a Nest module. `scheduler.ts` is a pure function with no I/O. `schedule-context.builder.ts` maps the loaded rows to scheduler input (pure). |
| Dealerships, Technicians, Service types, Customers | `src/modules/dealerships`, `src/modules/technicians`, `src/modules/service-types`, `src/modules/customers` | Entities, and one repository per used entity on a shared `BaseRepository` (dealership, opening hours, bay, technician, working hours, service type, customer, vehicle). Each module exports its repositories. TypeORM APIs and QueryBuilder. Raw SQL only for the advisory lock (plus the `SELECT 1` health probe). |
| Health, Metrics | `src/modules/health`, `src/modules/metrics` | `GET /health`. `GET /metrics` and `MetricsService` (Prometheus registry). |
| Database | `src/database` | Data source. Hand-written SQL migration including `btree_gist` and the `EXCLUDE` constraints. Idempotent seed: 2 dealerships, 5 bays, 6 technicians, skills, service types, customers, vehicles. |
| Common | `src/common` | Config, error codes and `AppException`, response interceptor, exception filter, clock, `base/` (`AppBaseEntity`, `BaseRepository`). |
| Shared | `src/shared/types`, `src/shared/constants`, `src/shared/utils` | Shared types and interfaces (`time`, `scheduler`, `appointment`, `error`, `clock`, `health`, `logging`) and constants (booking rules, PostgreSQL error codes and constraint names, routes, time). Class files declare neither. `utils/time.ts` holds local-day and `+07:00` helpers. |

Cross-cutting behaviour:

- **Envelope.** `ResponseInterceptor` wraps results as `{success, statusCode, message, data, timestamp}`. `HttpExceptionFilter` turns every error into `{success:false, statusCode, code, message, path, timestamp}`. `/metrics` is never wrapped.
- **Validation.** One global `ValidationPipe` (whitelist, forbid unknown fields, transform). Timestamps must carry an offset. Path IDs are parsed as UUIDs, so a malformed ID is `400`, not a database error.
- **Time.** Every local-time decision goes through Luxon with `APP_TIMEZONE` (default `Asia/Ho_Chi_Minh`). The DB connection also sets `TimeZone` to that zone. Behaviour does not depend on the host time zone.

## 3. Data model

**Resources** — what a dealership can offer (many-to-many links are stored in `bay_service_types` and `technician_skills`):

```mermaid
erDiagram
    DEALERSHIP ||--o{ OPENING_HOURS : "open on"
    DEALERSHIP ||--o{ SERVICE_BAY : "owns"
    DEALERSHIP ||--o{ TECHNICIAN : "employs"
    TECHNICIAN ||--o{ WORKING_HOURS : "works"
    SERVICE_BAY }o--o{ SERVICE_TYPE : "can perform"
    TECHNICIAN }o--o{ SKILL : "has"
    SERVICE_TYPE }o--|| SKILL : "requires"
```

**Booking** — one appointment, one segment per service, each segment holding one bay and one technician:

```mermaid
erDiagram
    CUSTOMER ||--o{ VEHICLE : "owns"
    CUSTOMER ||--o{ APPOINTMENT : "books"
    VEHICLE ||--o{ APPOINTMENT : "brought in"
    DEALERSHIP ||--o{ APPOINTMENT : "at"
    APPOINTMENT ||--|{ APPOINTMENT_SERVICE : "split into"
    APPOINTMENT_SERVICE }o--|| SERVICE_TYPE : "does"
    APPOINTMENT_SERVICE }o--|| SERVICE_BAY : "uses"
    APPOINTMENT_SERVICE }o--|| TECHNICIAN : "assigned to"

    APPOINTMENT {
        timestamptz arrival_at
        timestamptz estimated_completion_at
        varchar status
        varchar idempotency_key
    }
    APPOINTMENT_SERVICE {
        smallint sequence
        timestamptz start_at
        timestamptz end_at
        varchar status
    }
```

- A service type needs exactly one skill. A bay declares directly which service types it can do. Bay and technician are independent resources, paired per segment.
- `appointments` holds the booking header (who, which vehicle, where, arrival, estimated completion, status `CONFIRMED` or `CANCELLED`, optional unique `idempotency_key`). `appointment_services` holds one segment per service: service type, bay, technician, `[start_at, end_at)`, a snapshot of the duration, and a copy of the header status.
- The status is copied onto each segment because an exclusion constraint's `WHERE` can only see its own row. Header and segments change in the same transaction.
- Opening hours and technician working hours are weekly templates in local time, one window per ISO weekday. A missing row means closed or off that day.
- `timestamptz` stores an instant, not the input offset. The API formats output in the app time zone.
- Schema changes only through migrations (`synchronize: false`).

## 4. Double-booking prevention

Approaches considered:

1. **Application check plus PostgreSQL `EXCLUDE` constraints.** Chosen. The database is the source of truth and is correct across any number of app instances and any write path.
2. **Row or advisory locks only.** Correct only if every write path remembers to lock. Used here only to reduce contention.
3. **Redis distributed lock.** Rejected. A lock can expire during a pause or slow query, can be lost on failover, can be bypassed by other write paths, and adds a network hop and failure mode without reducing database load.

The constraints (all on half-open ranges `tstzrange(start, end, '[)')`, so back-to-back segments do not conflict, and only for `CONFIRMED` rows):

- `appointments_vehicle_no_overlap`: same `vehicle_id`.
- `appointment_services_bay_no_overlap`: same `bay_id`.
- `appointment_services_technician_no_overlap`: same `technician_id`.

Cancelled rows do not block, so cancelling frees the resources.

## 5. Booking data flow

`POST /appointments`, inside one `READ COMMITTED` transaction:

1. Take `pg_advisory_xact_lock(hashtext(dealership_id))`. This serialises bookings within one dealership so concurrent requests do not keep colliding. Other dealerships proceed in parallel.
2. Load candidate bays, technicians, working hours and confirmed segments for the arrival day.
3. Run the pure scheduler.
4. Insert the header and the segments.
5. Commit.

```mermaid
sequenceDiagram
    participant C as Client
    participant API as AppointmentsController
    participant S as AppointmentsService
    participant SCH as Scheduler (pure)
    participant DB as PostgreSQL
    C->>API: POST /appointments (Idempotency-Key)
    API->>API: validate DTO (offset required)
    API->>S: book(cmd)
    S->>DB: BEGIN
    S->>DB: pg_advisory_xact_lock(dealership)
    S->>DB: load bays, technicians, hours, busy segments
    S->>SCH: schedule(...)
    SCH-->>S: segments | NO_CAPACITY
    S->>DB: INSERT appointment + segments
    alt EXCLUDE violation (23P01)
        DB-->>S: error
        S->>S: retry (max 3 attempts)
    else ok
        S->>DB: COMMIT
        S-->>API: appointment
        API-->>C: 201 Created
    end
```

The `EXCLUDE` constraints remain the guarantee. If a write bypasses the advisory lock, the insert fails with SQLSTATE `23P01`. The service re-runs the transaction (3 attempts in total) and then returns `409 CONCURRENT_CONFLICT`. A violation of the vehicle constraint is not retried and returns `409 VEHICLE_ALREADY_BOOKED` at once.

**Idempotency.** If `Idempotency-Key` matches an existing appointment, that appointment is returned with `200` and nothing new is created. Shortcut: the payload is not compared with the original request.

**Cancel.** Runs in a transaction that updates status and `cancelled_at` on the header and all segments. Only a `CONFIRMED` appointment with a future arrival can be cancelled. Cancelling an already cancelled appointment returns `200` with the current state. If arrival has passed the result is `422 APPOINTMENT_STARTED`.

### Scheduling algorithm

`schedule(arrivalAt, services[], openingWindow, bays[], technicians[], busyIntervals)` returns segments or `NO_CAPACITY`. It does no I/O, so it is unit-tested exhaustively.

1. Resolve the local day of `arrivalAt` and the opening window. Reject with `DEALERSHIP_CLOSED` if the dealership is closed that day or arrival is outside `[open, close)`.
2. Set `cursor = arrivalAt`. For each service in the given order:
   - Candidate bays are active, in the same dealership and mapped to the service type.
   - Candidate technicians are active, in the same dealership, hold the required skill and have a shift that day.
   - Candidate start times `t >= cursor` are `cursor`, every end of a busy interval of a candidate bay or technician, and every candidate technician's shift start, sorted ascending.
   - Pick the first `t` where some bay and some technician are free for `[t, t+d)`, the technician's shift covers it, and `t+d <= close`.
   - Tie-break: prefer the previous segment's bay and technician, then name, then id.
   - Set `cursor = t + d`.
3. If any service cannot be placed, return `NO_CAPACITY`.
4. `estimated_completion_at` is the end of the last segment.

Example: arrival 08:00, oil change (30 min) then alignment (60 min), and the alignment bay is busy until 09:15.

```mermaid
gantt
    dateFormat HH:mm
    axisFormat %H:%M
    section Bay 1
    Oil change (Tech A)      :done, 08:00, 30m
    section Bay 3
    Existing booking         :crit, 08:00, 75m
    Alignment (Tech B)       :active, 09:15, 60m
    section Vehicle
    Waiting in parking       :08:30, 45m
```

Greedy is enough because services keep their order and every segment has a fixed duration. An earlier cursor never removes options for the next segment, so placing each segment as early as possible gives the earliest completion for that order. Optimising across orderings is out of scope.

## 6. API and errors

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/appointments` | Book. Optional `Idempotency-Key`. `201` new, `200` replay. |
| `GET` | `/appointments/{id}` | Fetch with segments. |
| `GET` | `/appointments?dealershipId=&date=YYYY-MM-DD` | List a dealership's appointments for a local day. |
| `POST` | `/appointments/{id}/cancel` | Cancel. |
| `GET` | `/health` | Liveness and DB check. |
| `GET` | `/metrics` | Prometheus metrics. |

| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Malformed body, query or UUID, timestamp without offset, impossible date, empty or duplicate `serviceTypeIds`. |
| 404 | `NOT_FOUND` | Dealership, customer, vehicle, service type or appointment missing. |
| 422 | `ARRIVAL_IN_PAST` | `arrivalAt` is not in the future. |
| 422 | `VEHICLE_NOT_OWNED` | Vehicle does not belong to the customer. |
| 422 | `DEALERSHIP_CLOSED` | Closed that day, or arrival outside opening hours. |
| 422 | `SERVICE_NOT_OFFERED` | Service type inactive, or no active bay or no active technician with the skill. |
| 422 | `APPOINTMENT_STARTED` | Cancel after arrival. |
| 409 | `NO_CAPACITY` | Cannot fit all segments before closing on the arrival day. |
| 409 | `VEHICLE_ALREADY_BOOKED` | Vehicle has an overlapping confirmed appointment. |
| 409 | `CONCURRENT_CONFLICT` | Lost the race on every attempt. |
| 500 | `INTERNAL_ERROR` | Unexpected error (stack is logged, not returned). |

## 7. Technology

| Choice | Why |
|---|---|
| Node.js 24, TypeScript | Chosen by the author. |
| NestJS 11 | Layered structure, DI, testing module, Swagger integration. |
| PostgreSQL 17 | `tstzrange` and `EXCLUDE USING gist` give a database-level no-overlap guarantee. |
| TypeORM 1.x | First-class NestJS integration. Raw SQL migrations carry the constraints. |
| class-validator, class-transformer | Validation at the trust boundary. |
| @nestjs/swagger | Generates the OpenAPI spec. |
| Luxon | Explicit-zone date arithmetic that does not depend on the host time zone. |
| nestjs-pino | Single-line JSON logs with request id. |
| prom-client | `/metrics`. |
| Jest, supertest, Testcontainers | Unit, HTTP and real-PostgreSQL tests. |
| Docker Compose | One command to run PostgreSQL and the API. |

## 8. Observability

- **Logs.** `nestjs-pino`, single-line JSON to stdout. Request bodies are logged with sensitive fields masked (`LOG_REDACT_PATHS`: `notes`, `authorization`), so a request can be traced by its id without leaking free-text customer data. Each request has an id taken from `X-Request-Id` or generated, and echoed in the response header. The booking outcome is logged with dealership, appointment id, segment count, retry count and error code. `/health` and `/metrics` are not access-logged.
- **Metrics.** `booking_requests_total{outcome}` (`confirmed`, `idempotent_replay`, `no_capacity`, `closed`, `not_offered`, `vehicle_conflict`, `conflict`, `rejected` for other 4xx, `error` for unexpected 500s), `booking_duration_seconds` histogram, `booking_retries_total`, plus default Node.js process metrics, at `/metrics`.
- **Health.** `/health` checks database connectivity and returns `503` when the database is down.
- **Tracing (plan, not implemented).** Add OpenTelemetry auto-instrumentation for HTTP, NestJS and `pg`, exported over OTLP to a collector (Jaeger or Tempo). Attach the request id and dealership id to spans so a slow booking can be traced from the HTTP request through the advisory lock wait, the scheduling reads and the insert. The `booking_retries_total` metric and trace spans together would show lock contention.

## 9. Assumptions

- One organisation with several dealership sites (multi-site, not multi-tenant). Every bay, technician and appointment belongs to one dealership.
- Vietnam only, one time zone, `Asia/Ho_Chi_Minh` (UTC+7, no DST), set by `APP_TIMEZONE` and not stored per dealership.
- API timestamps must include an offset. Responses use `+07:00`.
- Opening hours and technician hours are weekly templates in local time, one window per day.
- A service type needs exactly one skill. A bay declares directly the service types it can do.
- Services run in the order the customer listed them, one after another, with possible waiting between them. The vehicle waits in an unlimited parking area.
- An appointment must finish on the arrival day, within opening hours.
- Intervals are half-open `[start, end)`.
- Customers, vehicles and master data are seeded. A vehicle can only be booked by its owner.

## 10. Future extensions

- `technician_time_off` and a holidays table per dealership, subtracted from availability.
- Split shifts: drop the one-window-per-day unique key on technician hours.
- A capability layer between bays and service types.
- Multi-tenant: `tenant_id` on every table with row-level security, tenant taken from the auth token.
- Multiple time zones: `dealerships.timezone` (IANA) with a zone-aware date library.
- Availability search and alternative-slot suggestions on `NO_CAPACITY`, with Redis caching if read load justifies it.
- Reordering services to finish earlier.
- Post-booking lifecycle states and rescheduling.
- Authentication, master-data CRUD, notifications.

## 11. How GenAI was used in design

I used Claude Code as a design partner before any code was written. For each open question it laid out two or three options with trade-offs and a recommendation, and I made the call. The decisions are recorded in `docs/ai-collaboration-log.md`.

- **Requirements before schema.** I asked for a business analysis of every entity first, so the table design would not need rework.
- **Double-booking.** I raised the database-vs-application (Redis) question. We compared both; I chose PostgreSQL `EXCLUDE` constraints as the guarantee, with a per-dealership advisory lock only to reduce contention.
- **Domain model.** I chose multi-site over multi-tenant, defined a bay as a work area offering specific services (direct bay-to-service mapping instead of the AI's capability layer), rejected the AI's one-service-per-appointment proposal for UX reasons in favour of per-service segments, and decided the customer picks only arrival time and services while the system assigns technicians and times.
- **Time.** I limited the system to one time zone. When the AI planned hand-rolled `+7` arithmetic I pushed for a library because servers often run in UTC, so all local-time logic uses Luxon with an explicit zone. The AI showed me the PostgreSQL docs on `timestamptz` (the instant is stored, not the offset), which is why output formatting is explicit.
- **Conventions.** Plain layers instead of DDD-style folders, reuse of my own response interceptor and exception filter (with four changes), `nestjs-pino` instead of my older logging interceptor, `created_at`/`updated_at` on every table, Mermaid diagrams in this document.
- **Verification of the design.** An independent AI reviewer read the written spec as a builder would and listed the questions it could not answer; each was resolved before planning. During implementation every task was reviewed against this design, and later I asked for one repository per entity, shared types and a shared base entity after reading the code.
