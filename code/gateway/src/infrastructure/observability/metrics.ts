import type { FastifyInstance } from 'fastify';

/** Upper bounds, in seconds, of the latency histogram buckets. */
const BUCKETS = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5] as const;

interface Series {
  count: number;
  sumSeconds: number;
  readonly buckets: number[];
}

/**
 * Request metrics of the published API in the Prometheus text format:
 * a counter per route, method and status, and a latency histogram per
 * route. They feed the service-level indicators of Activity 16.
 */
export class GatewayMetrics {
  private readonly requests = new Map<string, number>();
  private readonly latency = new Map<string, Series>();

  constructor(private readonly prefixes: readonly string[]) {}

  routeOf(url: string): string {
    return (
      this.prefixes.find(
        (prefix) =>
          url.startsWith(prefix) &&
          (url.length === prefix.length ||
            '/?'.includes(url[prefix.length] ?? '')),
      ) ?? 'other'
    );
  }

  record(url: string, method: string, status: number, seconds: number): void {
    const route = this.routeOf(url);
    const key = `route="${route}",method="${method}",status="${status}"`;
    this.requests.set(key, (this.requests.get(key) ?? 0) + 1);

    const series = this.latency.get(route) ?? {
      count: 0,
      sumSeconds: 0,
      buckets: BUCKETS.map(() => 0),
    };
    series.count += 1;
    series.sumSeconds += seconds;
    BUCKETS.forEach((bound, index) => {
      if (seconds <= bound)
        series.buckets[index] = (series.buckets[index] ?? 0) + 1;
    });
    this.latency.set(route, series);
  }

  render(): string {
    const lines = [
      '# HELP gateway_requests_total Requests answered by the gateway.',
      '# TYPE gateway_requests_total counter',
      ...[...this.requests].map(
        ([labels, value]) => `gateway_requests_total{${labels}} ${value}`,
      ),
      '# HELP gateway_request_duration_seconds Latency of the requests.',
      '# TYPE gateway_request_duration_seconds histogram',
    ];
    for (const [route, series] of this.latency) {
      BUCKETS.forEach((bound, index) => {
        lines.push(
          `gateway_request_duration_seconds_bucket{route="${route}",le="${bound}"} ${series.buckets[index] ?? 0}`,
        );
      });
      lines.push(
        `gateway_request_duration_seconds_bucket{route="${route}",le="+Inf"} ${series.count}`,
        `gateway_request_duration_seconds_sum{route="${route}"} ${series.sumSeconds.toFixed(6)}`,
        `gateway_request_duration_seconds_count{route="${route}"} ${series.count}`,
      );
    }
    return `${lines.join('\n')}\n`;
  }
}

export function registerMetrics(
  app: FastifyInstance,
  metrics: GatewayMetrics,
): void {
  app.addHook('onResponse', async (request, reply) => {
    if (request.url === '/metrics') return;
    metrics.record(
      request.url,
      request.method,
      reply.statusCode,
      reply.elapsedTime / 1000,
    );
  });
  app.get('/metrics', async (_request, reply) =>
    reply.type('text/plain; version=0.0.4').send(metrics.render()),
  );
}
