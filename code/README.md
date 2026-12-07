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
npm run build
docker compose up -d            # RabbitMQ (optional: events wait in memory)
export JWT_SECRET=dev-secret
npm start -w @hotel-booking/room-inventory-service
npm start -w @hotel-booking/booking-service
npm start -w @hotel-booking/payment-service
npm start -w @hotel-booking/notification-service
npm start -w @hotel-booking/api-gateway

# access token for the protected operations
npm run token -w @hotel-booking/api-gateway -- web-app
```

Gateway endpoints: `/v1/*` (public API), `/health/services`, `/catalog`
and `/metrics`. Load tests: see `tests/performance/README.md`.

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
web/                      booking UI (not part of this delivery)
tests/performance/        autocannon load tests
```

Dependency rule: `infrastructure → application → domain`. The domain layer never imports a framework.

## Naming

Files in kebab-case with a role suffix (`create-booking.use-case.ts`, `booking.entity.ts`,
`in-memory-booking.repository.ts`, `booking.controller.ts`); classes PascalCase; functions and
variables camelCase; constants UPPER_SNAKE_CASE.
