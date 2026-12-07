import { describe, expect, it } from 'vitest';
import {
  signAccessToken,
  verifyAccessToken,
} from '../../src/infrastructure/security/jwt.js';

const SECRET = 'test-secret';
const NOW = 1_800_000_000;

describe('access tokens', () => {
  it('accepts a token signed with the secret and not expired', () => {
    const token = signAccessToken({ sub: 'web-app', exp: NOW + 60 }, SECRET);
    expect(verifyAccessToken(token, SECRET, NOW)).toEqual({
      valid: true,
      claims: { sub: 'web-app', exp: NOW + 60 },
    });
  });

  it('rejects a token signed with another secret', () => {
    const token = signAccessToken({ sub: 'x', exp: NOW + 60 }, 'other');
    expect(verifyAccessToken(token, SECRET, NOW)).toEqual({
      valid: false,
      reason: 'invalid signature',
    });
  });

  it('rejects an expired token', () => {
    const token = signAccessToken({ sub: 'x', exp: NOW }, SECRET);
    expect(verifyAccessToken(token, SECRET, NOW)).toEqual({
      valid: false,
      reason: 'token expired',
    });
  });

  it('rejects a token whose claims were changed after signing', () => {
    const token = signAccessToken({ sub: 'guest', exp: NOW + 60 }, SECRET);
    const [header, , signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 'admin', exp: NOW + 60 }),
    ).toString('base64url');
    expect(
      verifyAccessToken(`${header}.${forged}.${signature}`, SECRET, NOW).valid,
    ).toBe(false);
  });

  it('rejects the "none" algorithm and malformed tokens', () => {
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.e30.`;
    expect(verifyAccessToken(none, SECRET, NOW).valid).toBe(false);
    expect(verifyAccessToken('not-a-token', SECRET, NOW).valid).toBe(false);
  });
});
