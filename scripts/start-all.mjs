// Starts the whole system (built with `npm run build`): four services, the
// API Gateway and the web app, with development defaults for the settings
// that have no value. Stop everything with Ctrl+C.
import process from 'node:process';
import concurrently from 'concurrently';

const defaults = {
  JWT_SECRET: 'dev-secret-change-me',
  GATEWAY_URL: 'http://localhost:3000',
  // Lets the web app show the simulated e-mails (development only).
  NOTIFICATION_SERVICE_URL: 'http://localhost:3004',
};
const env = { ...defaults, ...process.env };

const services = [
  ['inventory', '@hotel-booking/room-inventory-service', 'blue'],
  ['booking', '@hotel-booking/booking-service', 'green'],
  ['payment', '@hotel-booking/payment-service', 'yellow'],
  ['notification', '@hotel-booking/notification-service', 'magenta'],
  ['gateway', '@hotel-booking/api-gateway', 'cyan'],
  ['web', '@hotel-booking/web', 'white'],
];

const { result } = concurrently(
  services.map(([name, workspace, color]) => ({
    name,
    command: `npm start -w ${workspace}`,
    prefixColor: color,
    env,
  })),
  { killOthersOn: ['failure'] },
);

result.catch(() => process.exit(1));
