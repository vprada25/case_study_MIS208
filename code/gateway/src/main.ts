import { buildApp } from './app.js';

const env = process.env;
const port = Number(env['GATEWAY_PORT'] ?? 3000);
const jwtSecret = env['JWT_SECRET'];
if (!jwtSecret) {
  console.error('JWT_SECRET is required');
  process.exit(1);
}

const app = buildApp({
  logger: true,
  jwtSecret,
  rateLimit: {
    limit: Number(env['RATE_LIMIT_PER_MINUTE'] ?? 100),
    windowMs: 60_000,
  },
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
