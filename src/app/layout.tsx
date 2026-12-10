import type { Metadata } from 'next';
import { Inter, Fraunces } from 'next/font/google';
import './globals.css';
import { siteMetadata } from '../lib/metadata';
import { JsonLd } from '../components/JsonLd';
import { Analytics } from '../components/Analytics';
import { BookingModalHost } from '../components/booking/BookingModalHost';

const inter = Inter({ subsets: ['latin'], variable: '--font-body' });
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
});

export const metadata: Metadata = siteMetadata;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${inter.variable} ${fraunces.variable} ${inter.className}`} suppressHydrationWarning>
        <JsonLd />
        {children}
        {/* Los botones "Reservar cita" abren la reserva en una ventana, sin salir de la página */}
        <BookingModalHost />
        {/* Google Tag Manager / GA4: solo cargan si la visita acepta las cookies */}
        <Analytics />
      </body>
    </html>
  );
}
