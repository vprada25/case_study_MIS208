import { createHmac, timingSafeEqual } from 'node:crypto';

/** Claims the gateway needs from an access token. */
export interface AccessClaims {
  /** Client or user identifier; also the rate-limit key. */
  readonly sub: string;
  /** Expiry, in seconds since the epoch. */
  readonly exp: number;
  readonly scope?: string;
}

export type TokenCheck =
  | { readonly valid: true; readonly claims: AccessClaims }
  | { readonly valid: false; readonly reason: string };

const encode = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

const sign = (data: string, secret: string): Buffer =>
  createHmac('sha256', secret).update(data).digest();

/** Issues an HS256 JWT. Used by tests and by the dev token script. */
export function signAccessToken(claims: AccessClaims, secret: string): string {
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${data}.${sign(data, secret).toString('base64url')}`;
}

function parseJson(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
}

function isClaims(value: unknown): value is AccessClaims {
  if (typeof value !== 'object' || value === null) return false;
  const claims = value as Record<string, unknown>;
  return typeof claims['sub'] === 'string' && typeof claims['exp'] === 'number';
}

/** Validates an HS256 JWT: algorithm, signature and expiry. */
export function verifyAccessToken(
  token: string,
  secret: string,
  nowSeconds: number,
): TokenCheck {
  const parts = token.split('.');
  const [header, payload, signature] = parts;
  if (parts.length !== 3 || !header || !payload || !signature) {
    return { valid: false, reason: 'malformed token' };
  }
  const headerJson = parseJson(header);
  if (
    typeof headerJson !== 'object' ||
    headerJson === null ||
    (headerJson as Record<string, unknown>)['alg'] !== 'HS256'
  ) {
    return { valid: false, reason: 'unsupported algorithm' };
  }
  const expected = sign(`${header}.${payload}`, secret);
  const received = Buffer.from(signature, 'base64url');
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return { valid: false, reason: 'invalid signature' };
  }
  const claims = parseJson(payload);
  if (!isClaims(claims)) return { valid: false, reason: 'invalid claims' };
  if (claims.exp <= nowSeconds)
    return { valid: false, reason: 'token expired' };
  return { valid: true, claims };
}
