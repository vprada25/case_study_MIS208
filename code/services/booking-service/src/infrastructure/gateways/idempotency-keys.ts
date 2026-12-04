import { createHash } from 'node:crypto';

/** Namespace for the keys this service sends (any fixed UUID works). */
const NAMESPACE = '0b8f0b7e-7c1e-4b55-9d34-5d3f4c2a1e60';

/**
 * Name-based UUID (RFC 9562, version 5). The same operation, such as
 * "charge:BKG-20270115-3F9A2C", always produces the same Idempotency-Key,
 * so a retry, a recovery or a duplicated message never charges twice.
 */
export function deterministicUuid(name: string): string {
  const namespace = Buffer.from(NAMESPACE.replaceAll('-', ''), 'hex');
  const bytes = createHash('sha1')
    .update(namespace)
    .update(name)
    .digest()
    .subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
