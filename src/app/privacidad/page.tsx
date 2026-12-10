import type { Metadata } from 'next';
import Link from 'next/link';
import { HOSPITAL } from '../../constants/links';

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description: 'Cómo se usan y protegen los datos de las pacientes del consultorio del Dr. Álex Criollo en Ambato.',
  alternates: { canonical: '/privacidad' },
};

const sections = [
  {
    title: 'Quién es responsable de tus datos',
    body: `Dr. Álex Criollo R., ginecólogo y obstetra, con consultorio en ${HOSPITAL.name}, ${HOSPITAL.office}, ${HOSPITAL.street}, ${HOSPITAL.city}. Contacto: WhatsApp 099 269 6599 o info@dralexcriollo.com.`,
  },
  {
    title: 'Qué datos pedimos',
    body: 'Al reservar una cita: nombres, apellidos, número de cédula, número de WhatsApp y, si decides escribirlo, un comentario sobre el motivo de la consulta.',
  },
  {
    title: 'Para qué los usamos',
    body: 'Solo para registrar, confirmar y recordarte tu cita, y para tu atención médica. No vendemos tus datos ni los compartimos con terceros con fines publicitarios.',
  },
  {
    title: 'Cómo los protegemos',
    body: 'Se guardan en una base de datos con acceso restringido al consultorio. La información médica se maneja con confidencialidad.',
  },
  {
    title: 'Cookies y analítica',
    body: 'Solo si aceptas las cookies usamos herramientas de Google (Tag Manager y Analytics) para contar visitas y clics en botones como WhatsApp, llamar o reservar. Nunca enviamos tu nombre, cédula, teléfono ni el motivo de consulta. Puedes cambiar tu decisión en «Preferencias de cookies», al pie de la página.',
  },
  {
    title: 'Tus derechos',
    body: 'Según la Ley Orgánica de Protección de Datos Personales del Ecuador, puedes pedir el acceso, la actualización, la rectificación o la eliminación de tus datos, o retirar tu autorización, escribiendo por WhatsApp o al correo indicado.',
  },
];

export default function PrivacidadPage() {
  return (
    <main className="min-h-screen bg-[--bg-primary] py-12 md:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Link href="/" className="mb-6 inline-block text-sm font-semibold text-[#6A4C93] hover:text-[#583C7E]">
          ← Volver al inicio
        </Link>
        <h1 className="font-display text-4xl font-semibold text-gray-900">Política de privacidad</h1>
        <p className="mt-2 text-sm text-gray-500">Última actualización: diciembre de 2026</p>

        <div className="mt-8 space-y-6 rounded-3xl bg-white p-6 shadow-lg shadow-[#6A4C93]/5 md:p-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="font-display text-xl font-semibold text-gray-900">{section.title}</h2>
              <p className="mt-2 leading-relaxed text-gray-600">{section.body}</p>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
