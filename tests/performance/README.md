# Performance tests

autocannon load tests of the published API (Activity 15). Four scenarios:

1. Availability search sent straight to `room-inventory-service`.
2. The same search through the API Gateway, to measure its overhead.
3. Booking creation through the gateway in one hotel: the whole saga (room
   hold, payment, hold confirmation and event publication). Every request
   books a different night, so no booking is rejected for lack of rooms.
4. The same load spread over three hotels, to check whether the per-hotel
   lock of the inventory service limits throughput.

## Run

```bash
npm run build
export JWT_SECRET=dev-secret RATE_LIMIT_PER_MINUTE=1000000
# one terminal per process (or append &)
npm start -w @hotel-booking/room-inventory-service
npm start -w @hotel-booking/booking-service
npm start -w @hotel-booking/payment-service
npm start -w @hotel-booking/api-gateway

npm run test:performance
```

`LOAD_CONNECTIONS` (default 50) and `LOAD_DURATION_S` (default 20) tune the
load. The rate limit is raised on purpose: with the default (100 requests
per minute per client) the gateway answers 429 almost at once, which is
what it must do in production.
