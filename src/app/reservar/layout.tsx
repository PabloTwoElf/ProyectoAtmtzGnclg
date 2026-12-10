import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Reservar cita',
  description:
    'Reserva en línea tu cita de ginecología y obstetricia en Ambato con el Dr. Álex Criollo: control prenatal, ecografía, Papanicolaou, valoración para parto o cesárea. Hospital Santa Inés, consultorio 205.',
  alternates: { canonical: '/reservar' },
};

export default function ReservarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
