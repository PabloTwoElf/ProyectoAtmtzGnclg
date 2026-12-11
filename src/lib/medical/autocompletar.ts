/**
 * Autocompletado que aprende: cada texto que el doctor guarda (antecedentes, motivos, examen físico, plan,
 * indicaciones y medicamentos) se vuelve una sugerencia para la siguiente vez, ordenada por cuántas veces la usó.
 *
 * - `aprender()` corre en el servidor sobre los textos ya guardados.
 * - `sugerencias()` + `buscar()` corren en el navegador mientras se escribe.
 * - Las frases base (BASE) son el punto de partida mientras todavía no hay historial.
 *
 * Se trabaja por "tramos": en "Sí presenta: hipertensión, diab" se completa solo el último tramo ("diab").
 */
import type { PrescriptionItem } from './types';

export type Campo =
  | 'allergies'
  | 'personalHistory'
  | 'surgicalHistory'
  | 'familyHistory'
  | 'cycles'
  | 'contraception'
  | 'reason'
  | 'physicalExam'
  | 'plan'
  | 'instructions'
  | 'medication'
  | 'quantity'
  | 'dose'
  | 'frequency'
  | 'duration';

export type DosisAprendida = Pick<PrescriptionItem, 'quantity' | 'dose' | 'frequency' | 'duration'>;

export interface Aprendido {
  /** Por campo: [texto, veces que se usó], de más a menos usado */
  campos: Partial<Record<Campo, Array<[string, number]>>>;
  /** Medicamento (normalizado) → cantidad, dosis, frecuencia y duración que más se recetaron */
  medicamentos: Record<string, DosisAprendida>;
}

/** Textos ya guardados de los que se aprende (los más recientes primero). */
export interface TextSamples {
  patients: Array<Partial<Record<'allergies' | 'personalHistory' | 'surgicalHistory' | 'familyHistory' | 'cycles' | 'contraception', string | null>>>;
  evolutions: Array<{ reason?: string | null; physicalExam?: string | null; plan?: string | null }>;
  prescriptions: Array<{ items?: PrescriptionItem[] | null; instructions?: string | null }>;
}

export interface Sugerencia {
  texto: string;
  veces: number;
}

// ---------------------------------------------------------------------------
// Frases de partida y botones rápidos
// ---------------------------------------------------------------------------

const NEGACIONES = ['Niega', 'Ninguno', 'No refiere'];
const SI_PRESENTA = 'Sí presenta:';

export const BASE: Record<Campo, string[]> = {
  allergies: [...NEGACIONES, 'Ninguna conocida', SI_PRESENTA, 'Penicilina', 'Amoxicilina', 'Sulfas', 'AINES', 'Ibuprofeno', 'Ácido acetilsalicílico', 'Metronidazol', 'Látex', 'Yodo'],
  personalHistory: [
    ...NEGACIONES,
    SI_PRESENTA,
    'Hipertensión arterial',
    'Diabetes mellitus tipo 2',
    'Hipotiroidismo',
    'Hipertiroidismo',
    'Asma',
    'Anemia',
    'Migraña',
    'Epilepsia',
    'Síndrome de ovario poliquístico',
    'Infección de vías urinarias a repetición',
    'Obesidad',
    'Depresión',
  ],
  surgicalHistory: [
    ...NEGACIONES,
    SI_PRESENTA,
    'Cesárea',
    'Apendicectomía',
    'Colecistectomía',
    'Legrado uterino',
    'Ligadura de trompas',
    'Histerectomía',
    'Miomectomía',
    'Quistectomía de ovario',
    'Conización cervical',
    'Herniorrafia',
  ],
  familyHistory: [
    ...NEGACIONES,
    SI_PRESENTA,
    'Madre con hipertensión arterial',
    'Padre con hipertensión arterial',
    'Madre con diabetes mellitus tipo 2',
    'Padre con diabetes mellitus tipo 2',
    'Madre con cáncer de mama',
    'Madre con cáncer de cuello uterino',
    'Hermana con cáncer de mama',
    'Abuela con cáncer de mama',
    'Madre con hipotiroidismo',
  ],
  cycles: ['28/5 regulares', '30/5 regulares', '30/4 regulares', 'Irregulares', 'Amenorrea', 'Menopausia', 'Oligomenorrea', 'Polimenorrea'],
  contraception: [
    'Ninguno',
    'Preservativo',
    'Anticonceptivos orales combinados',
    'DIU de cobre',
    'DIU hormonal (levonorgestrel)',
    'Implante subdérmico',
    'Medroxiprogesterona trimestral',
    'Inyectable mensual',
    'Ligadura de trompas',
    'Método natural',
    'Vasectomía de la pareja',
  ],
  reason: [
    'Control prenatal',
    'Control ginecológico',
    'Control post parto',
    'Planificación familiar',
    'Resultados de exámenes',
    'Revisión de ecografía',
    'Papanicolaou',
    'Dolor pélvico',
    'Sangrado vaginal anormal',
    'Flujo vaginal',
    'Retraso menstrual',
    'Dolor mamario',
    'Control de DIU',
    'Infertilidad',
  ],
  physicalExam: [
    'Paciente consciente, orientada, hidratada',
    'Mamas simétricas, sin masas palpables',
    'Abdomen blando, depresible, no doloroso a la palpación',
    'Genitales externos normales',
    'Especuloscopía: cérvix sin lesiones, sin sangrado',
    'Tacto vaginal: cérvix posterior, cerrado',
    'Útero de tamaño normal, anexos no palpables',
    'Altura uterina acorde a edad gestacional',
    'Frecuencia cardiaca fetal presente',
    'Movimientos fetales presentes',
    'Sin edema en miembros inferiores',
  ],
  plan: [
    'Control en 4 semanas',
    'Control con resultados',
    'Ecografía obstétrica',
    'Ecografía transvaginal',
    'Ecografía de mamas',
    'Biometría hemática, EMO y urocultivo',
    'Papanicolaou',
    'Continuar con ácido fólico',
    'Signos de alarma explicados',
    'Tratamiento según receta',
  ],
  instructions: [
    'Tomar abundante líquido',
    'Dieta balanceada',
    'Reposo relativo',
    'Abstinencia sexual durante el tratamiento',
    'No realizar duchas vaginales',
    'Tomar la medicación con alimentos',
    'Acudir por emergencia si presenta sangrado vaginal, dolor abdominal intenso o fiebre',
    'Traer resultados al próximo control',
  ],
  medication: [], // los medicamentos de partida vienen de MEDICAMENTOS_SUGERIDOS (catalogs.ts)
  quantity: ['1 (uno)', '2 (dos)', '7 (siete)', '10 (diez)', '14 (catorce)', '20 (veinte)', '21 (veintiuno)', '30 (treinta)', '60 (sesenta)'],
  dose: ['1 tableta', '2 tabletas', '1 cápsula', '1 óvulo vaginal', '1 aplicación vaginal', '1 sobre', '1 ampolla'],
  frequency: ['cada 8 horas', 'cada 12 horas', 'cada 24 horas', 'antes de dormir', 'una sola vez', 'cada 6 horas', 'en caso de dolor'],
  duration: ['dosis única', '3 días', '5 días', '7 días', '10 días', '14 días', '30 días', 'hasta nueva indicación'],
};

/** Botones rápidos debajo del campo (solo con el campo vacío). */
export const RAPIDOS: Partial<Record<Campo, string[]>> = {
  allergies: ['Niega', SI_PRESENTA],
  personalHistory: ['Niega', SI_PRESENTA],
  surgicalHistory: ['Niega', SI_PRESENTA],
  familyHistory: ['Niega', SI_PRESENTA],
  contraception: ['Ninguno'],
};

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

/** Para comparar: minúsculas, sin tildes, sin espacios dobles ni puntuación al final. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:]+$/, '')
    .trim();
}

const SEPARADORES = /[\n,;:]/;

/** Tramos de un texto: "Sí presenta: HTA, diabetes" → ["Sí presenta", "HTA", "diabetes"] */
export function tramos(texto: string): string[] {
  return texto
    .split(SEPARADORES)
    .map((t) => t.replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.]+$/g, ''))
    .filter((t) => t.length >= 2 && t.length <= 90);
}

const NEGACION_RE = /^(niega|ninguno|ninguna|ningun|nada|no|no refiere|no conocidas?|ninguna conocida|niega alergias?( conocidas)?|no refiere alergias?( conocidas)?|sin alergias?( conocidas)?|n\/?a|-)$/;

/** ¿El texto dice algo real? "Niega", "Ninguna", "No refiere"… cuentan como sin dato. */
export function tieneDato(texto: string | null | undefined): texto is string {
  if (!texto) return false;
  const n = normalizar(texto);
  return n.length > 0 && !NEGACION_RE.test(n);
}

// ---------------------------------------------------------------------------
// Aprender (servidor)
// ---------------------------------------------------------------------------

const MAX_POR_CAMPO = 300;

class Contador {
  private readonly mapa = new Map<string, { texto: string; veces: number; formas: Map<string, number> }>();

  sumar(texto: string | null | undefined) {
    const limpio = texto?.replace(/\s+/g, ' ').trim();
    if (!limpio) return;
    const clave = normalizar(limpio);
    if (!clave) return;
    const entrada = this.mapa.get(clave) ?? { texto: limpio, veces: 0, formas: new Map<string, number>() };
    entrada.veces += 1;
    // Se muestra como lo escribe más veces el doctor (mayúsculas, tildes)
    const forma = (entrada.formas.get(limpio) ?? 0) + 1;
    entrada.formas.set(limpio, forma);
    if (forma > (entrada.formas.get(entrada.texto) ?? 0)) entrada.texto = limpio;
    this.mapa.set(clave, entrada);
  }

  /** Un texto completo cuenta entero (si es corto) y además cada uno de sus tramos. */
  sumarTexto(texto: string | null | undefined) {
    if (!texto?.trim()) return;
    const entero = texto.replace(/\s+/g, ' ').trim();
    const partes = tramos(texto);
    if (entero.length <= 160 && !(partes.length === 1 && normalizar(partes[0]) === normalizar(entero))) this.sumar(entero);
    for (const parte of partes) this.sumar(parte);
  }

  lista(): Array<[string, number]> {
    return Array.from(this.mapa.values())
      .sort((a, b) => b.veces - a.veces || a.texto.length - b.texto.length)
      .slice(0, MAX_POR_CAMPO)
      .map((e) => [e.texto, e.veces]);
  }
}

export function aprender(samples: TextSamples): Aprendido {
  const contadores = new Map<Campo, Contador>();
  const contador = (campo: Campo) => {
    if (!contadores.has(campo)) contadores.set(campo, new Contador());
    return contadores.get(campo)!;
  };

  for (const p of samples.patients) {
    for (const campo of ['allergies', 'personalHistory', 'surgicalHistory', 'familyHistory', 'cycles', 'contraception'] as const) {
      contador(campo).sumarTexto(p[campo]);
    }
  }
  for (const e of samples.evolutions) {
    contador('reason').sumarTexto(e.reason);
    contador('physicalExam').sumarTexto(e.physicalExam);
    contador('plan').sumarTexto(e.plan);
  }

  // Por medicamento: la combinación cantidad/dosis/frecuencia/duración más usada (en empate, la más reciente)
  const combinaciones = new Map<string, Map<string, { dosis: DosisAprendida; veces: number; orden: number }>>();
  let orden = 0;
  for (const rx of samples.prescriptions) {
    contador('instructions').sumarTexto(rx.instructions);
    for (const item of rx.items ?? []) {
      if (!item?.medication?.trim()) continue;
      contador('medication').sumar(item.medication);
      contador('quantity').sumar(item.quantity);
      contador('dose').sumar(item.dose);
      contador('frequency').sumar(item.frequency);
      contador('duration').sumar(item.duration);
      const dosis: DosisAprendida = {
        quantity: item.quantity?.trim() ?? '',
        dose: item.dose?.trim() ?? '',
        frequency: item.frequency?.trim() ?? '',
        duration: item.duration?.trim() ?? '',
      };
      if (!dosis.dose && !dosis.frequency && !dosis.duration) continue;
      const med = normalizar(item.medication);
      const porMed = combinaciones.get(med) ?? new Map();
      const clave = JSON.stringify(dosis);
      const actual = porMed.get(clave) ?? { dosis, veces: 0, orden: orden++ };
      actual.veces += 1;
      porMed.set(clave, actual);
      combinaciones.set(med, porMed);
    }
  }

  const medicamentos: Record<string, DosisAprendida> = {};
  combinaciones.forEach((porMed, med) => {
    const mejor = Array.from(porMed.values()).sort((a, b) => b.veces - a.veces || a.orden - b.orden)[0];
    if (mejor) medicamentos[med] = mejor.dosis;
  });

  const campos: Aprendido['campos'] = {};
  contadores.forEach((c, campo) => {
    const lista = c.lista();
    if (lista.length) campos[campo] = lista;
  });
  return { campos, medicamentos };
}

// ---------------------------------------------------------------------------
// Sugerir (navegador)
// ---------------------------------------------------------------------------

/** Lo aprendido primero (por uso), luego las frases de partida que falten. */
export function sugerencias(campo: Campo, aprendido: Aprendido | null, extra: string[] = []): Sugerencia[] {
  const porClave = new Map<string, Sugerencia>();
  for (const texto of [...BASE[campo], ...extra]) {
    const clave = normalizar(texto);
    if (clave && !porClave.has(clave)) porClave.set(clave, { texto, veces: 0 });
  }
  for (const [texto, veces] of aprendido?.campos[campo] ?? []) {
    const clave = normalizar(texto);
    if (!clave) continue;
    const base = porClave.get(clave);
    // Si coincide con una frase de partida se conserva su forma ("Sí presenta:" con los dos puntos)
    porClave.set(clave, { texto: base?.veces === 0 ? base.texto : texto, veces: (base?.veces ?? 0) + veces });
  }
  return Array.from(porClave.values()).sort((a, b) => b.veces - a.veces);
}

/**
 * Sugerencias para lo que se está escribiendo. Primero las que empiezan igual, luego las que tienen una palabra
 * que empieza igual y al final las que lo contienen; dentro de cada grupo, las más usadas.
 */
export function buscar(lista: Sugerencia[], consulta: string, limite = 6): Sugerencia[] {
  const q = normalizar(consulta);
  if (!q) return lista.slice(0, limite);
  const palabras = q.split(' ');
  const resultado: Array<Sugerencia & { grupo: number }> = [];
  for (const s of lista) {
    const n = normalizar(s.texto);
    if (n === q) continue; // ya está escrito completo
    if (!palabras.every((p) => n.includes(p))) continue;
    const grupo = n.startsWith(q) ? 0 : n.split(/[\s/(-]+/).some((w) => w.startsWith(palabras[0])) ? 1 : 2;
    resultado.push({ ...s, grupo });
  }
  return resultado
    .sort((a, b) => a.grupo - b.grupo || b.veces - a.veces || a.texto.length - b.texto.length)
    .slice(0, limite)
    .map(({ texto, veces }) => ({ texto, veces }));
}

/** Tramo que se está escribiendo: desde el último separador antes del cursor hasta el cursor. */
export function tramoActual(texto: string, cursor: number): { inicio: number; consulta: string; trasSeparador: boolean } {
  let inicio = cursor;
  while (inicio > 0 && !SEPARADORES.test(texto[inicio - 1])) inicio--;
  const crudo = texto.slice(inicio, cursor);
  const espacios = crudo.length - crudo.trimStart().length;
  return { inicio: inicio + espacios, consulta: crudo.trim(), trasSeparador: inicio > 0 };
}

/** Reemplaza el tramo actual por la sugerencia y devuelve el texto nuevo y dónde queda el cursor. */
export function completar(texto: string, cursor: number, sugerencia: string): { texto: string; cursor: number } {
  const { inicio } = tramoActual(texto, cursor);
  const antes = texto.slice(0, inicio);
  // Tras ":" o "," va un espacio; tras un salto de línea, no
  const separacion = antes && /[,;:]$/.test(antes) ? ' ' : '';
  // "Sí presenta:" deja listo el espacio para seguir escribiendo el antecedente
  const insercion = separacion + sugerencia + (/[:]$/.test(sugerencia) ? ' ' : '');
  const despues = texto.slice(cursor);
  return { texto: antes + insercion + despues, cursor: antes.length + insercion.length };
}

/** Dosis aprendida para un medicamento (o nada si nunca se recetó). */
export function dosisDe(medicamento: string, aprendido: Aprendido | null): DosisAprendida | null {
  if (!aprendido || !medicamento.trim()) return null;
  return aprendido.medicamentos[normalizar(medicamento)] ?? null;
}
