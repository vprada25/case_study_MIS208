# Hotel Booking System on SOA

Case Study 208 · Universidad CESUMA · Master's in Software Engineering ·
_Ingeniería de Software Orientada a Servicios (SOA)_ · MIS 208.

A hotel chain needs a booking system where customers book rooms in real
time, pay, and receive automatic notifications. This repository holds the
working implementation: four services, an API Gateway and a web app, written
in TypeScript with Clean Architecture. The academic report is delivered
through the university campus.

## Architecture

| Process                  | Port | Responsibility                                                                                                               |
| ------------------------ | ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| `web`                    | 3005 | Next.js booking app for customers; calls only the gateway                                                                    |
| `api-gateway`            | 3000 | Single entry point `/v1`: routing, JWT auth, rate limiting, correlation id, contract catalog, metrics and version retirement |
| `room-inventory-service` | 3001 | Rooms, rates and real-time availability; room holds                                                                          |
| `booking-service`        | 3002 | Booking lifecycle and the orchestrated booking saga                                                                          |
| `payment-service`        | 3003 | Idempotent payments and refunds (simulated provider)                                                                         |
| `notification-service`   | 3004 | E-mails to the customer from booking events (internal)                                                                       |
| RabbitMQ                 | 5672 | Event bus between the services                                                                                               |

Services talk REST + JSON and publish OpenAPI 3.1 contracts; booking
creation is an orchestrated saga with compensations; notifications react to
events published on RabbitMQ (AsyncAPI contracts in each publisher).

## Run it locally

### Prerequisites

- **Node.js 20 or newer** (the repo pins 20 in `.nvmrc`; with nvm run
  `nvm use`) and npm 10.
- **Docker** with Docker Compose, for RabbitMQ. Without it the system still
  works, but the notification e-mails are not delivered (see below).
- Free ports 3000–3005, 5672 and 15672.

### Step by step

```bash
git clone https://github.com/vprada25/case_study_MIS208.git
cd case_study_MIS208
npm install              # installs every workspace
npm run build            # compiles the services, the gateway and the web app
docker compose up -d     # starts RabbitMQ and waits for it in the background
npm run start:all        # starts the 4 services, the gateway and the web app
```

`npm run start:all` prints the logs of every process with its name as a
prefix and stops all of them with Ctrl+C (or when one of them fails). It uses
development defaults (`JWT_SECRET=dev-secret-change-me`,
`GATEWAY_URL=http://localhost:3000`, `NOTIFICATION_SERVICE_URL=http://localhost:3004`);
any variable you export first wins.

### Try the flow

Open http://localhost:3005 and:

1. Search a hotel, dates and number of guests.
2. Book a room with the test card **`tok_visa_approved`**. The booking page
   shows it CONFIRMED and, after a second or two, the confirmation e-mail
   sent by the notification service (reload if it is not there yet).
3. Cancel the booking: a cancellation e-mail arrives too.
4. Book again with **`tok_card_declined`**: the payment is declined, the room
   is released and the booking ends as not completed.
5. Open **Estado del sistema** to see the health of every service.

Other useful addresses while the system runs:

| What                                | URL                                                     |
| ----------------------------------- | ------------------------------------------------------- |
| Web app                             | http://localhost:3005                                   |
| Health of every service             | http://localhost:3000/health/services                   |
| Contract catalog                    | http://localhost:3000/catalog                           |
| Gateway metrics (Prometheus format) | http://localhost:3000/metrics                           |
| Swagger UI of each service          | http://localhost:3001/docs … http://localhost:3004/docs |
| RabbitMQ management                 | http://localhost:15672 (guest / guest)                  |

To call the API by hand, get an access token and send it to the gateway:

```bash
TOKEN=$(JWT_SECRET=dev-secret-change-me npm run -s token -w @hotel-booking/api-gateway)
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/v1/bookings/BKG-...
```

The availability search (`GET /v1/rooms/availability`) is public and needs
no token.

### Without Docker

Skip `docker compose up -d`. Bookings, payments and cancellations work the
same; the booking service keeps its events in memory while RabbitMQ is
unreachable, so no e-mail reaches the notification service.

### Develop one process

Every workspace has a `dev` script with hot reload, for example:

```bash
npm run dev -w @hotel-booking/booking-service
JWT_SECRET=dev-secret-change-me npm run dev -w @hotel-booking/api-gateway
JWT_SECRET=dev-secret-change-me npm run dev -w @hotel-booking/web
```

Ports and URLs can be changed with the variables listed in `.env.example`.

## Tests and quality checks

```bash
npm test                 # unit and integration tests of every workspace
npm run lint             # ESLint
npm run typecheck        # TypeScript in strict mode
npm run format:check     # Prettier
```

The two RabbitMQ adapter tests run only against a real broker:

```bash
docker compose up -d
RABBITMQ_URL=amqp://localhost:5672 npm test -w @hotel-booking/rabbitmq-event-bus
```

End-to-end test of the whole flow in a real browser (system running):

```bash
npx playwright install chromium   # once
npm run test:e2e
```

Load tests with autocannon: see [`tests/performance/README.md`](tests/performance/README.md).

## Troubleshooting

| Symptom                                            | Fix                                                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `EADDRINUSE` when starting                         | A process from an earlier run still holds the port; stop it (`lsof -i :3005`) and start again       |
| Tests fail with `Cannot find module ...binding...` | Dependencies were installed on another OS or copied from another machine; run `npm ci`              |
| `401 Unauthorized` from the gateway                | The token was signed with another `JWT_SECRET`; use the same value as the gateway                   |
| `429 Too Many Requests`                            | The gateway allows 100 requests per minute per client; raise `RATE_LIMIT_PER_MINUTE` for load tests |
| No e-mails on the booking page                     | RabbitMQ is not running: `docker compose up -d`, then book again                                    |
| Playwright cannot find Chromium                    | Run `npx playwright install chromium`                                                               |

## Project structure

```
packages/shared-kernel/      Result, Money, DomainError, DomainEvent, EventBus port, idempotency
packages/rabbitmq-event-bus/ EventBus adapter for RabbitMQ
services/<name>-service/
  openapi.yaml               service contract (asyncapi.yaml for published events)
  src/domain/                entities, value objects, domain events and errors
  src/application/           use cases (one class per use case, execute()) and ports
  src/infrastructure/        adapters: HTTP routes, gateways to other services, persistence, messaging
  src/app.ts                 composition root (dependency wiring)
  src/main.ts                process entry point
  test/unit  test/integration
gateway/                     API Gateway
web/                         Next.js booking app (talks only to the gateway)
scripts/start-all.mjs        starts the whole system
tests/performance/           autocannon load tests
tests/e2e/                   Playwright end-to-end test of the whole flow
```

Dependency rule: `infrastructure → application → domain`. The domain layer
never imports a framework.

## Conventions

- All code, file names and identifiers in English.
- Files in kebab-case with a role suffix (`create-booking.use-case.ts`,
  `in-memory-booking-repository.ts`, `booking.routes.ts`); classes in
  PascalCase; functions and variables in camelCase; constants in
  UPPER_SNAKE_CASE.
- [Conventional Commits](https://www.conventionalcommits.org/) in English,
  e.g. `feat(booking): add create booking use case`.
