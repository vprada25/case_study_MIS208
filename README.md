# Case Study 208 — Hotel Booking System on SOA

Universidad CESUMA · Master's in Software Engineering · *Ingeniería de Software Orientada a Servicios (SOA)* · MIS 208.

A hotel chain needs a booking system where customers book rooms in real time, pay, and receive
automatic notifications. This repository holds the working implementation and the academic report.

## Layout

| Folder | Content |
|---|---|
| [`code/`](code) | TypeScript monorepo (Node.js + Fastify services, API Gateway, Next.js web) following Clean Architecture |
| [`docs/report/`](docs/report) | Academic report source (Spanish, APA 7): `contenido.md`, cover data, figures |
| [`docs/plan/`](docs/plan) | Case plan and traceability (activity → deliverable → evidence) |
| `docs/output/` | Generated `.docx`/`.pdf` (not versioned) |

## Architecture at a glance

| Service | Port | Responsibility |
|---|---|---|
| `api-gateway` | 3000 | Single entry point `/v1`, routing, auth, rate limiting |
| `room-inventory-service` | 3001 | Rooms, rates, real-time availability |
| `booking-service` | 3002 | Booking lifecycle, saga orchestration |
| `payment-service` | 3003 | Idempotent (simulated) payments |
| `notification-service` | 3004 | Customer notifications from booking events |

REST + JSON with OpenAPI 3 contracts, orchestration for booking composition, and an event bus
(in-memory for development, broker adapter for production) for notifications.

## Conventions

- All code, file names and identifiers in English; the report is in Spanish.
- [Conventional Commits](https://www.conventionalcommits.org/) in English, e.g. `feat(booking-service): add create booking use case`.
