# web

Booking web app in Next.js (App Router). The browser only talks to this
app's server, which calls the API Gateway (`/v1`) with an access token
signed on the server, so the JWT secret never reaches the browser.

| Page                    | What it does                                       | API Gateway call                           |
| ----------------------- | -------------------------------------------------- | ------------------------------------------ |
| `/`                     | Search availability and prices                     | `GET /v1/rooms/availability`               |
| `/book`                 | Customer data and test card, then pay and book     | `POST /v1/bookings` with `Idempotency-Key` |
| `/bookings/[bookingId]` | Booking status, cancellation                       | `GET /v1/bookings/{id}`, `POST .../cancel` |
| `/bookings`             | Find a booking by its code                         | —                                          |
| `/system`               | Health of every service and links to the contracts | `GET /health/services`                     |

Test cards of the simulated payment provider: `tok_visa_approved` and
`tok_card_declined`.

Settings: `GATEWAY_URL` (default `http://localhost:3000`) and `JWT_SECRET`
(the same as the gateway). In development only, `NOTIFICATION_SERVICE_URL`
shows on the booking page the e-mails the notification service sent; that
service is internal and is not published by the gateway.

```bash
npm run build -w @hotel-booking/web
npm start -w @hotel-booking/web     # http://localhost:3005
```
