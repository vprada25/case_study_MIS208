import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';

describe('GET /health', () => {
  const app = buildApp();
  afterAll(() => app.close());

  it('reports the service as UP', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'UP',
      service: 'room-inventory-service',
    });
  });
});
