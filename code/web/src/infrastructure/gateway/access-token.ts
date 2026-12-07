import { createHmac } from 'node:crypto';

const encode = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * HS256 access token that identifies this web app before the API Gateway.
 * It is signed on the server, so the secret never reaches the browser.
 */
export function signAccessToken(
  subject: string,
  secret: string,
  nowMs: number,
  ttlSeconds = 300,
): string {
  const claims = { sub: subject, exp: Math.floor(nowMs / 1000) + ttlSeconds };
  const data = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  const signature = createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  return `${data}.${signature}`;
}
