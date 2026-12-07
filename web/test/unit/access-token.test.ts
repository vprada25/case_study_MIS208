import { describe, expect, it } from 'vitest';
import { verifyAccessToken } from '../../../gateway/src/infrastructure/security/jwt';
import { signAccessToken } from '../../src/infrastructure/gateway/access-token';

describe('access token of the web app', () => {
  it('is accepted by the gateway while it has not expired', () => {
    const now = Date.UTC(2027, 0, 1);
    const token = signAccessToken('web-app', 'secret', now, 300);
    expect(verifyAccessToken(token, 'secret', now / 1000 + 299)).toEqual({
      valid: true,
      claims: { sub: 'web-app', exp: now / 1000 + 300 },
    });
    expect(verifyAccessToken(token, 'secret', now / 1000 + 300).valid).toBe(
      false,
    );
  });
});
