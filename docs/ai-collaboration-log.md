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
