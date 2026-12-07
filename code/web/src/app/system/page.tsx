import {
  gatewayUrl,
  servicesHealth,
} from '../../infrastructure/gateway/gateway-client';

export const dynamic = 'force-dynamic';

export default async function SystemPage() {
  const health = await servicesHealth();
  const publicGateway = process.env['GATEWAY_PUBLIC_URL'] ?? gatewayUrl();
  return (
    <section className="card">
      <h1>Estado del sistema</h1>
      {!health ? (
        <p className="alert error">
          El API Gateway no responde en {gatewayUrl()}.
        </p>
      ) : (
        <>
          <p>
            Estado general:{' '}
            <span
              className={`badge ${health.status === 'UP' ? 'confirmed' : 'failed'}`}
            >
              {health.status === 'UP' ? 'Operativo' : 'Degradado'}
            </span>
          </p>
          <table>
            <thead>
              <tr>
                <th>Servicio</th>
                <th>Estado</th>
                <th>Contrato</th>
              </tr>
            </thead>
            <tbody>
              {health.services.map((entry) => (
                <tr key={entry.service}>
                  <td>
                    <code>{entry.service}</code>
                  </td>
                  <td>
                    <span
                      className={`badge ${entry.status === 'UP' ? 'confirmed' : 'failed'}`}
                    >
                      {entry.status}
                    </span>
                  </td>
                  <td>
                    <a
                      href={`${publicGateway}/catalog/${entry.service}/openapi.json`}
                    >
                      OpenAPI
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            Datos de <code>/health/services</code> del API Gateway. Métricas en{' '}
            <a href={`${publicGateway}/metrics`}>/metrics</a>.
          </p>
        </>
      )}
    </section>
  );
}
