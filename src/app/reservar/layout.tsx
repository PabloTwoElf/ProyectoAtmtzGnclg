import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Reservar cita',
  description:
    'Reserva en línea tu cita de ginecología y obstetricia en Ambato con el Dr. Álex Criollo: control prenatal de embarazo normal y alto riesgo, consulta ginecológica, Papanicolaou y colposcopía, cirugía ginecológica y valoración para parto y cesárea. Hospital Santa Inés, consultorio 205.',
  alternates: { canonical: '/reservar' },
};

export default function ReservarLayout({ children }: { children: React.ReactNode }) {
  return children;
}
