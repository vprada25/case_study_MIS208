import type { FastifyInstance } from 'fastify';
import { sendProblem } from '../http/problem.js';

/** Retirement plan of one published API version. */
export interface VersionLifecycle {
  /** Prefix of the retiring version, e.g. /v1/bookings. */
  readonly prefix: string;
  /** Since when the version is deprecated (it keeps working). */
  readonly deprecatedAt: Date;
  /** When the gateway stops routing it. */
  readonly sunsetAt: Date;
  /** Prefix of the version that replaces it, e.g. /v2/bookings. */
  readonly successor: string;
  /** Migration guide for consumers. */
  readonly documentation: string;
}

const matches = (url: string, prefix: string): boolean =>
  url === prefix ||
  url.startsWith(`${prefix}/`) ||
  url.startsWith(`${prefix}?`);

/**
 * Announces deprecated versions in every response, with the Deprecation
 * (RFC 9745) and Sunset (RFC 8594) headers and links to the successor and
 * to the migration guide. After the sunset date the version answers 410.
 */
export function registerVersionLifecycle(
  app: FastifyInstance,
  lifecycles: readonly VersionLifecycle[],
  now: () => number,
): void {
  if (lifecycles.length === 0) return;
  const find = (url: string): VersionLifecycle | undefined =>
    lifecycles.find((lifecycle) => matches(url, lifecycle.prefix));

  app.addHook('onRequest', async (request, reply) => {
    const lifecycle = find(request.url);
    if (!lifecycle) return;
    const deprecatedAt = Math.floor(lifecycle.deprecatedAt.getTime() / 1000);
    void reply.headers({
      deprecation: `@${deprecatedAt}`,
      sunset: lifecycle.sunsetAt.toUTCString(),
      link: [
        `<${lifecycle.successor}>; rel="successor-version"`,
        `<${lifecycle.documentation}>; rel="deprecation"`,
      ].join(', '),
    });
    if (now() >= lifecycle.sunsetAt.getTime()) {
      return sendProblem(
        reply,
        410,
        'API_VERSION_RETIRED',
        `${lifecycle.prefix} was retired; use ${lifecycle.successor}`,
      );
    }
  });
}
