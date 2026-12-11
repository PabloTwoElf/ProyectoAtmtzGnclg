/**
 * Datos de prueba realistas para el modo local (sin Supabase).
 * Todo es ficticio: nombres, cédulas (válidas pero inventadas) y teléfonos.
 * Las fechas se calculan a partir de "hoy" para que la agenda siempre tenga movimiento.
 */
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../auth/password';
import { LINKS } from '@/constants/links';
import { addDays, blocksForDate, clinicIso, isClosedDate, minutesOf } from '@/lib/schedule';
import { gestationalAgeFromFum } from '@/lib/medical/obstetrics';
import type {
  AppointmentStatus,
  Evolution,
  Patient,
  PaymentMethod,
  PrescriptionItem,
  PrescriptionTemplate,
  Service,
} from '@/lib/medical/types';
import type { AppointmentRow, ChargeRow, LocalDb, PrescriptionRow } from './local-types';

export const DEMO_EMAIL = 'doctor@demo.local';
export const DEMO_PASSWORD = 'Demo2026!';

const SERVICES: Service[] = [
  { id: '5e0e0000-0000-4000-8000-000000000001', name: 'Consulta ginecológica', description: 'Valoración ginecológica completa', durationMinutes: 30, priceUsd: 50, isActive: true },
  { id: '5e0e0000-0000-4000-8000-000000000002', name: 'Control prenatal de embarazo normal y alto riesgo', description: 'Seguimiento del embarazo normal y del embarazo de alto riesgo', durationMinutes: 30, priceUsd: 75, isActive: true },
  // Ya no se ofrece: queda inactivo para las citas antiguas
  { id: '5e0e0000-0000-4000-8000-000000000003', name: 'Ecografía obstétrica o ginecológica', description: 'Ecografía del embarazo o ginecológica', durationMinutes: 30, priceUsd: 60, isActive: false },
  { id: '5e0e0000-0000-4000-8000-000000000004', name: 'Papanicolaou y colposcopía', description: 'Prevención del cáncer de cuello uterino', durationMinutes: 30, priceUsd: 40, isActive: true },
  { id: '5e0e0000-0000-4000-8000-000000000005', name: 'Valoración para parto y cesárea', description: 'Planificación del parto normal o de la cesárea humanizada', durationMinutes: 30, priceUsd: 50, isActive: true },
  { id: '5e0e0000-0000-4000-8000-000000000006', name: 'Cirugía ginecológica', description: 'Valoración y planificación de la cirugía ginecológica', durationMinutes: 30, priceUsd: 50, isActive: true },
];
const [CONSULTA, PRENATAL, ECO, PAP, PARTO] = SERVICES;

// [nombres, apellidos, edad, semanas de embarazo, G, P, A, C, grupo sanguíneo, alergias]
const PEOPLE: Array<[string, string, number, number | null, number, number, number, number, string, string | null]> = [
  ['María José', 'Pérez Núñez', 29, 32, 2, 1, 0, 0, 'O+', null],
  ['Gabriela', 'Sánchez Llerena', 34, 24, 3, 0, 1, 1, 'A+', 'Penicilina'],
  ['Daniela', 'Villacís Mayorga', 26, 12, 1, 0, 0, 0, 'O+', null],
  ['Valeria', 'Robalino Freire', 31, 38, 2, 0, 0, 1, 'B+', null],
  ['Carolina', 'Altamirano Sevilla', 41, null, 3, 2, 0, 1, 'O+', null],
  ['Paola', 'Paredes Lozada', 23, null, 0, 0, 0, 0, 'A-', 'Sulfas'],
  ['Andrea', 'Naranjo Chávez', 37, 8, 2, 1, 0, 0, 'O+', null],
  ['Fernanda', 'Barona Ortiz', 52, null, 3, 3, 0, 0, 'O+', null],
  ['Jessica', 'Moreno Jácome', 28, null, 1, 1, 0, 0, 'AB+', null],
  ['Mishel', 'Medina Toapanta', 19, 16, 1, 0, 0, 0, 'O+', null],
  ['Karla', 'Guevara Analuisa', 33, null, 2, 1, 1, 0, 'O-', null],
  ['Verónica', 'Lescano Silva', 45, null, 2, 0, 0, 2, 'A+', 'Ibuprofeno'],
  ['Diana', 'Tamayo Pazmiño', 30, 28, 1, 0, 0, 0, 'O+', null],
  ['Lorena', 'Carrasco Viteri', 39, null, 4, 2, 1, 1, 'B+', null],
  ['Cristina', 'Gavilanes Pico', 27, null, 0, 0, 0, 0, 'O+', null],
  ['Estefanía', 'Aldás Montero', 35, 20, 3, 1, 1, 0, 'O+', null],
  ['Rosa', 'Masaquiza Caiza', 32, null, 3, 3, 0, 0, 'O+', null],
  ['Johanna', 'Sailema Quinatoa', 24, null, 1, 0, 0, 1, 'A+', null],
];

const TEMPLATES: Array<Omit<PrescriptionTemplate, 'id' | 'createdAt'>> = [
  {
    name: 'Suplementos prenatales',
    diagnosis: 'Z34.8 Supervisión de otros embarazos normales',
    items: [
      { medication: 'Ácido fólico 1 mg tabletas', quantity: '30 (treinta)', dose: '1 tableta', frequency: 'Cada día', duration: '30 días' },
      { medication: 'Sulfato ferroso 300 mg tabletas', quantity: '30 (treinta)', dose: '1 tableta', frequency: 'Cada día, lejos de las comidas', duration: '30 días' },
      { medication: 'Calcio 600 mg + vitamina D 400 UI tabletas', quantity: '30 (treinta)', dose: '1 tableta', frequency: 'Cada noche', duration: '30 días' },
    ],
    instructions: 'Tomar el hierro con jugo de naranja, no con leche ni café. Acudir a emergencia si hay sangrado, pérdida de líquido, dolor de cabeza intenso o disminución de movimientos fetales.',
  },
  {
    name: 'Candidiasis vulvovaginal',
    diagnosis: 'B37.3 Candidiasis de la vulva y de la vagina',
    items: [
      { medication: 'Clotrimazol 100 mg óvulos vaginales', quantity: '7 (siete)', dose: '1 óvulo', frequency: 'Cada noche', duration: '7 noches' },
    ],
    instructions: 'Usar ropa interior de algodón. Evitar duchas vaginales. Abstinencia sexual durante el tratamiento.',
  },
  {
    name: 'Dismenorrea',
    diagnosis: 'N94.6 Dismenorrea, no especificada',
    items: [
      { medication: 'Ibuprofeno 400 mg tabletas', quantity: '9 (nueve)', dose: '1 tableta', frequency: 'Cada 8 horas con alimentos', duration: '3 días' },
      { medication: 'Butilescopolamina 10 mg tabletas', quantity: '6 (seis)', dose: '1 tableta', frequency: 'Cada 8 horas si hay cólico', duration: '2 días' },
    ],
    instructions: 'Calor local en el abdomen. Si el dolor no cede o hay fiebre, acudir a control.',
  },
];

function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeCedula(rand: () => number): string {
  const digits = [1, 8, Math.floor(rand() * 6)];
  while (digits.length < 9) digits.push(Math.floor(rand() * 10));
  const coefficients = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;
  digits.forEach((digit, i) => {
    let product = digit * coefficients[i];
    if (product >= 10) product -= 9;
    sum += product;
  });
  return digits.join('') + (sum % 10 === 0 ? 0 : 10 - (sum % 10));
}

export interface SeedOptions {
  today: string;
  nowMs: number;
  /** Copia una foto del proyecto a .data y devuelve su URL pública, o null si no existe. */
  storePostImage: (sourceRelativePath: string) => Promise<{ fileName: string; url: string } | null>;
}

export async function buildSeed({ today, nowMs, storePostImage }: SeedOptions): Promise<LocalDb> {
  const rand = prng(20261210);
  const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];
  const created = new Date(nowMs).toISOString();

  // --- Pacientes
  const patients: Patient[] = PEOPLE.map(([firstName, lastName, age, weeks, gestas, partos, abortos, cesareas, bloodType, allergies], i) => {
    const birthDate = addDays(today, -(age * 365 + Math.floor(rand() * 300)));
    const fum = weeks !== null ? addDays(today, -(weeks * 7 + Math.floor(rand() * 7))) : age < 50 ? addDays(today, -Math.floor(5 + rand() * 25)) : null;
    const firstOfList = firstName.split(' ')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return {
      id: randomUUID(),
      idType: 'CEDULA',
      cedula: fakeCedula(rand),
      firstName,
      lastName,
      birthDate,
      phone: `+5939${String(Math.floor(10000000 + rand() * 89999999))}`,
      email: i % 3 === 0 ? `${firstOfList}.${lastName.split(' ')[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')}@correo.ec` : null,
      address: pick(['Ficoa, Ambato', 'Huachi Chico, Ambato', 'Atocha, Ambato', 'Izamba, Ambato', 'Pelileo', 'Píllaro', 'Centro, Ambato', 'Ingahurco, Ambato']),
      bloodType,
      allergies,
      personalHistory: i % 4 === 1 ? 'Hipotiroidismo en tratamiento con levotiroxina 50 mcg.' : i % 5 === 2 ? 'Niega antecedentes patológicos.' : null,
      surgicalHistory: cesareas > 0 ? `Cesárea (${cesareas}).` : i % 6 === 0 ? 'Apendicectomía.' : null,
      familyHistory: i % 3 === 0 ? 'Madre con hipertensión arterial. Abuela con diabetes tipo 2.' : null,
      menarche: 11 + Math.floor(rand() * 4),
      cycles: age >= 50 ? 'Menopausia' : pick(['28/5 regulares', '30/4 regulares', 'Irregulares', '26/6 regulares']),
      contraception: weeks !== null ? null : age >= 50 ? null : pick(['Ninguno', 'Preservativo', 'Implante subdérmico', 'DIU de cobre', 'Anticonceptivos orales']),
      gestas,
      partos,
      abortos,
      cesareas,
      fum,
      fppUltrasound: null,
      pregnant: weeks !== null,
      lastPap: rand() > 0.4 ? addDays(today, -Math.floor(60 + rand() * 500)) : null,
      notes: null,
      archivedAt: null,
      createdAt: new Date(nowMs - Math.floor((10 + rand() * 300) * 86400000)).toISOString(),
      updatedAt: created,
    };
  });

  // --- Citas: 3 semanas atrás y 2 adelante
  const appointments: AppointmentRow[] = [];
  const queue = [...patients].sort(() => rand() - 0.5);
  let cursor = 0;
  for (let offset = -21; offset <= 14; offset++) {
    const date = addDays(today, offset);
    let blocks = blocksForDate(date);
    // Hoy siempre hay movimiento en la demo, aunque no sea día de consulta
    if (offset === 0 && blocks.length === 0) blocks = [{ weekdays: [], start: '15:00', end: '18:00' }];
    if (blocks.length === 0 || isClosedDate(date)) continue;

    const slots = blocks.flatMap((block) => {
      const list: number[] = [];
      for (let m = minutesOf(block.start); m + 30 <= minutesOf(block.end); m += 30) list.push(m);
      return list;
    });
    const howMany = Math.min(slots.length, offset === 0 ? 5 : 2 + Math.floor(rand() * 3));
    const chosen = [...slots].sort(() => rand() - 0.5).slice(0, howMany).sort((a, b) => a - b);

    for (const minute of chosen) {
      const patient = queue[cursor++ % queue.length];
      const startAt = clinicIso(date, minute);
      const start = Date.parse(startAt);
      const weeks = patient.pregnant && patient.fum ? gestationalAgeFromFum(patient.fum, date)?.weeks ?? null : null;
      const service = patient.pregnant
        ? weeks !== null && weeks >= 34
          ? pick([PRENATAL, PARTO, ECO])
          : pick([PRENATAL, PRENATAL, ECO])
        : pick([CONSULTA, CONSULTA, PAP]);

      let status: AppointmentStatus;
      if (start + 30 * 60000 < nowMs) status = rand() < 0.9 ? 'COMPLETED' : 'CANCELLED';
      else if (offset === 0) status = rand() < 0.6 ? 'CONFIRMED' : 'PENDING';
      else status = rand() < 0.6 ? 'CONFIRMED' : 'PENDING';

      appointments.push({
        id: randomUUID(),
        patientId: patient.id,
        serviceId: service.id,
        startAt: new Date(start).toISOString(),
        endAt: new Date(start + service.durationMinutes * 60000).toISOString(),
        status,
        notes: status === 'PENDING' && rand() < 0.4 ? 'Reservó por la página web.' : null,
        contactName: null,
        contactPhone: null,
        paymentMethod: 'EN_CONSULTORIO',
        createdAt: created,
        updatedAt: created,
      });
    }
  }

  // --- Evoluciones, recetas y cobros de las citas atendidas
  const evolutions: Evolution[] = [];
  const prescriptions: PrescriptionRow[] = [];
  const charges: ChargeRow[] = [];
  let prescriptionFolio = 0;
  let chargeFolio = 0;

  const templates: PrescriptionTemplate[] = TEMPLATES.map((template) => ({ ...template, id: randomUUID(), createdAt: created }));
  const methods: PaymentMethod[] = ['EFECTIVO', 'EFECTIVO', 'EFECTIVO', 'TRANSFERENCIA', 'TRANSFERENCIA', 'TARJETA'];

  for (const apt of appointments.filter((a) => a.status === 'COMPLETED')) {
    const patient = patients.find((p) => p.id === apt.patientId)!;
    const service = SERVICES.find((s) => s.id === apt.serviceId)!;
    const visitDate = apt.startAt.slice(0, 10);
    const age = patient.pregnant && patient.fum ? gestationalAgeFromFum(patient.fum, visitDate) : null;
    const baseVitals = {
      systolic: 100 + Math.floor(rand() * 25),
      diastolic: 60 + Math.floor(rand() * 20),
      heartRate: 68 + Math.floor(rand() * 20),
      respRate: 16 + Math.floor(rand() * 4),
      temperature: Math.round((36.2 + rand() * 0.7) * 10) / 10,
      weight: Math.round((52 + rand() * 25) * 10) / 10,
      height: 150 + Math.floor(rand() * 15),
      spo2: 94 + Math.floor(rand() * 5),
    };

    let reason = 'Control ginecológico';
    let exam = 'Abdomen suave, depresible, no doloroso. Genitales externos sin alteraciones.';
    let diagnoses = [{ code: 'Z01.4', description: 'Examen ginecológico (general) (de rutina)' }];
    let plan = 'Control anual. Se explican signos de alarma.';
    let items: PrescriptionItem[] | null = null;
    let vitals: Evolution['vitals'] = baseVitals;

    if (service.id === PRENATAL.id || service.id === PARTO.id || service.id === ECO.id) {
      const weeks = age?.weeks ?? 20;
      vitals = {
        ...baseVitals,
        fetalHeartRate: weeks >= 10 ? 130 + Math.floor(rand() * 25) : null,
        fundalHeight: weeks >= 20 ? weeks - 2 + Math.floor(rand() * 3) : null,
      };
      if (service.id === ECO.id) {
        reason = `Ecografía obstétrica de control (${weeks} semanas)`;
        exam = 'Feto único, vivo, longitudinal. Placenta normoinserta. Líquido amniótico normal. Biometría acorde a la edad gestacional.';
        diagnoses = [{ code: 'Z36.3', description: 'Pesquisa prenatal de malformaciones usando ultrasonido' }];
        plan = 'Informe ecográfico entregado. Continuar controles prenatales.';
      } else if (service.id === PARTO.id) {
        reason = `Valoración para la vía del parto (${weeks} semanas)`;
        exam = 'Útero gestante, feto en presentación cefálica. Cuello posterior, formado, cerrado.';
        diagnoses = patient.cesareas > 0
          ? [{ code: 'O34.2', description: 'Atención materna por cicatriz uterina debida a cirugía previa' }]
          : [{ code: 'Z34.8', description: 'Supervisión de otros embarazos normales' }];
        plan = patient.cesareas > 0
          ? 'Se conversa sobre cesárea programada humanizada vs. parto vaginal después de cesárea. Exámenes prequirúrgicos.'
          : 'Se planifica parto normal en Hospital Santa Inés. Signos de trabajo de parto explicados.';
      } else {
        reason = `Control prenatal (${weeks} semanas)`;
        exam = `Útero gestante${weeks >= 20 ? ', altura uterina acorde a la edad gestacional' : ''}. Movimientos fetales presentes. Sin edemas.`;
        diagnoses = [
          patient.gestas <= 1
            ? { code: 'Z34.0', description: 'Supervisión de primer embarazo normal' }
            : { code: 'Z34.8', description: 'Supervisión de otros embarazos normales' },
        ];
        plan = 'Continuar suplementos. Control en 4 semanas. Signos de alarma explicados.';
        items = TEMPLATES[0].items;
      }
    } else if (service.id === PAP.id) {
      reason = 'Toma de Papanicolaou de control';
      exam = 'Especuloscopía: cuello uterino de aspecto sano, sin lesiones visibles. Se toma muestra citológica.';
      diagnoses = [{ code: 'Z12.4', description: 'Examen de pesquisa especial para tumor del cuello uterino' }];
      plan = 'Resultado en 15 días. Se enviará por WhatsApp.';
    } else if (rand() < 0.5) {
      reason = 'Flujo vaginal con prurito de 5 días';
      exam = 'Genitales externos eritematosos. Leucorrea blanquecina grumosa, sin mal olor.';
      diagnoses = [{ code: 'B37.3', description: 'Candidiasis de la vulva y de la vagina' }];
      plan = 'Tratamiento tópico. Control si persisten los síntomas.';
      items = TEMPLATES[1].items;
    } else {
      reason = 'Dolor menstrual intenso';
      exam = 'Abdomen suave, leve dolor a la palpación en hipogastrio. Ecografía sin hallazgos patológicos.';
      diagnoses = [{ code: 'N94.6', description: 'Dismenorrea, no especificada' }];
      plan = 'Analgesia en los días de menstruación. Control en 3 meses.';
      items = TEMPLATES[2].items;
    }

    const evolution: Evolution = {
      id: randomUUID(),
      patientId: patient.id,
      appointmentId: apt.id,
      visitAt: apt.startAt,
      reason,
      vitals,
      physicalExam: exam,
      diagnoses,
      plan,
      createdBy: DEMO_EMAIL,
      createdAt: apt.endAt,
      updatedAt: apt.endAt,
    };
    evolutions.push(evolution);

    if (items && rand() < 0.8) {
      prescriptionFolio += 1;
      prescriptions.push({
        id: randomUUID(),
        folio: prescriptionFolio,
        patientId: patient.id,
        evolutionId: evolution.id,
        diagnosis: `${diagnoses[0].code} ${diagnoses[0].description}`,
        items,
        instructions: TEMPLATES.find((t) => t.items === items)?.instructions ?? null,
        nextVisit: service.id === PRENATAL.id ? addDays(visitDate, 28) : null,
        issuedAt: apt.endAt,
        createdBy: DEMO_EMAIL,
        createdAt: apt.endAt,
      });
    }

    chargeFolio += 1;
    const recent = Date.parse(apt.startAt) > nowMs - 3 * 86400000;
    const pending = recent && rand() < 0.35;
    charges.push({
      id: randomUUID(),
      folio: chargeFolio,
      patientId: patient.id,
      appointmentId: apt.id,
      concept: service.name,
      amount: service.priceUsd,
      method: pick(methods),
      status: pending ? 'PENDIENTE' : 'PAGADO',
      chargedOn: visitDate,
      notes: null,
      billing:
        rand() < 0.4
          ? {
              idType: 'CEDULA',
              idNumber: patient.cedula,
              name: `${patient.firstName} ${patient.lastName}`.toUpperCase(),
              address: patient.address,
              email: patient.email,
              phone: patient.phone,
            }
          : null,
      paidAt: pending ? null : apt.endAt,
      invoiceStatus: 'SIN_FACTURA',
      sriAccessKey: null,
      sriAuthorization: null,
      createdAt: apt.endAt,
      updatedAt: apt.endAt,
    });
  }

  // --- Un bloqueo de ejemplo la próxima semana
  const blockDay = [5, 6, 7, 8, 9, 10, 11].map((n) => addDays(today, n)).find((d) => blocksForDate(d).length > 0);
  const blocks = blockDay
    ? [
        {
          id: randomUUID(),
          startAt: new Date(clinicIso(blockDay, minutesOf(blocksForDate(blockDay)[0].start))).toISOString(),
          endAt: new Date(clinicIso(blockDay, minutesOf(blocksForDate(blockDay)[0].start) + 120)).toISOString(),
          reason: 'Cirugía programada',
        },
      ]
    : [];

  // --- Publicaciones con fotos que ya están en el proyecto
  const postSources: Array<[string, string]> = [
    ['src/styles/Fotos/PartoCesarea.jpeg', 'Parto normal o cesárea humanizada: conversemos sobre tus opciones.'],
    ['src/styles/Fotos/Lactancia.jpeg', 'Lactancia materna: consejos para los primeros meses.'],
    ['src/styles/Fotos/Protegete VPH.jpeg', 'Vacuna contra el VPH: protégete del cáncer de cuello uterino.'],
  ];
  const posts: LocalDb["posts"] = [];
  for (let i = 0; i < postSources.length; i++) {
    const [source, caption] = postSources[i];
    const stored = await storePostImage(source);
    if (!stored) continue;
    posts.push({
      id: randomUUID(),
      imageUrl: stored.url,
      imagePath: stored.fileName,
      caption,
      linkUrl: LINKS.social.instagram.split('?')[0],
      network: 'instagram',
      createdAt: new Date(nowMs - i * 3 * 86400000).toISOString(),
    });
  }

  return {
    version: 1,
    seededOn: today,
    staff: [
      {
        id: '5e0e0000-0000-4000-8000-0000000000d1',
        email: DEMO_EMAIL,
        name: 'Dr. Álex Criollo (demo)',
        role: 'admin',
        passwordHash: await hashPassword(DEMO_PASSWORD),
        active: true,
        mustChangePassword: false,
        lastLoginAt: null,
        createdAt: null,
      },
    ],
    services: SERVICES,
    patients,
    appointments,
    blocks,
    evolutions,
    attachments: [],
    prescriptions,
    templates,
    charges,
    posts,
    counters: { prescription: prescriptionFolio, charge: chargeFolio },
    settings: {},
    pushSubscriptions: [],
  };
}
