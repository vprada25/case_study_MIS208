# hotel-booking-soa (code)

npm workspaces monorepo. Requires Node.js 20+.

```bash
npm install
npm run build
npm test
npm run lint
```

Run one service in watch mode:

```bash
npm run dev -w @hotel-booking/room-inventory-service
```

## Run the whole system

```bash
npm install
npm run build
docker compose up -d     # RabbitMQ: needed for the e-mail notifications
npm run start:all        # 4 services + API Gateway + web app
```

Open http://localhost:3005 and follow the flow: search, book with the test
card `tok_visa_approved`, see the confirmation e-mail, cancel, and try
again with `tok_card_declined`. `npm run start:all` uses development
defaults (for example `JWT_SECRET`); any variable already set wins.

| Process                    | URL                                                                |
| -------------------------- | ------------------------------------------------------------------ |
| Web app                    | http://localhost:3005                                              |
| API Gateway                | http://localhost:3000 (`/health/services`, `/catalog`, `/metrics`) |
| Swagger UI of each service | http://localhost:3001/docs … http://localhost:3004/docs            |
| RabbitMQ management        | http://localhost:15672 (guest / guest)                             |

Automated end-to-end test in a real browser, with the system running:

```bash
npx playwright install chromium   # once
npm run test:e2e
```

Access token to call the gateway by hand:
`JWT_SECRET=dev-secret-change-me npm run token -w @hotel-booking/api-gateway`.
Load tests: see `tests/performance/README.md`.

## Structure

```
packages/shared-kernel/   Result, DomainError, DomainEvent, EventBus port (no framework code)
services/<name>-service/
  src/domain/             entities, value objects, domain events, repository ports
  src/application/        use cases (one class per use case, execute()), DTOs, application ports
  src/infrastructure/     adapters: http controllers/routes, persistence, messaging
  src/app.ts              composition root (dependency wiring)
  src/main.ts             process entry point
  test/unit  test/integration
gateway/                  API Gateway
web/                      Next.js booking app (talks only to the gateway)
tests/performance/        autocannon load tests
tests/e2e/                Playwright end-to-end test of the whole flow
```

Dependency rule: `infrastructure → application → domain`. The domain layer never imports a framework.

## Naming

Files in kebab-case with a role suffix (`create-booking.use-case.ts`, `booking.entity.ts`,
`in-memory-booking.repository.ts`, `booking.controller.ts`); classes PascalCase; functions and
variables camelCase; constants UPPER_SNAKE_CASE.
