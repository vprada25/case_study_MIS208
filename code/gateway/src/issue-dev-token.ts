import { signAccessToken } from './infrastructure/security/jwt.js';

/**
 * Prints an access token for local testing:
 *   JWT_SECRET=... npm run token -w @hotel-booking/api-gateway -- web-app
 */
const secret = process.env['JWT_SECRET'];
if (!secret) {
  console.error('JWT_SECRET is required');
  process.exit(1);
}
const subject = process.argv[2] ?? 'web-app';
const oneHour = 60 * 60;
process.stdout.write(
  `${signAccessToken(
    { sub: subject, exp: Math.floor(Date.now() / 1000) + oneHour },
    secret,
  )}\n`,
);
