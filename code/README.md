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
web/                      Next.js UI
tests/performance/        autocannon load tests
```

Dependency rule: `infrastructure → application → domain`. The domain layer never imports a framework.

## Naming

Files in kebab-case with a role suffix (`create-booking.use-case.ts`, `booking.entity.ts`,
`in-memory-booking.repository.ts`, `booking.controller.ts`); classes PascalCase; functions and
variables camelCase; constants UPPER_SNAKE_CASE.
