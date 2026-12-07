import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Reservas · Cadena Hotelera',
  description:
    'Reserva habitaciones en tiempo real en los hoteles de la cadena.',
};

export default function RootLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <html lang="es">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            Cadena Hotelera
          </Link>
          <nav>
            <Link href="/">Buscar</Link>
            <Link href="/bookings">Mi reserva</Link>
            <Link href="/system">Estado del sistema</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="footer">
          Caso Práctico 208 · Sistema de reservas en SOA. Esta aplicación solo
          habla con el API Gateway.
        </footer>
      </body>
    </html>
  );
}
