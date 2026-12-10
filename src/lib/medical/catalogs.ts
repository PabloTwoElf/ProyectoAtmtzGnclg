/**
 * Catálogos de apoyo para el panel: diagnósticos CIE-10 frecuentes en gineco-obstetricia
 * y sugerencias de medicamentos. Son solo AYUDAS para escribir más rápido:
 * el doctor puede escribir cualquier código, diagnóstico o medicamento.
 */
import type { Diagnosis } from './types';

export const CIE10_FRECUENTES: Diagnosis[] = [
  // Controles y prevención
  { code: 'Z01.4', description: 'Examen ginecológico (general) (de rutina)' },
  { code: 'Z12.4', description: 'Examen de pesquisa especial para tumor del cuello uterino' },
  { code: 'Z30.0', description: 'Consejo y asesoramiento general sobre la anticoncepción' },
  { code: 'Z30.1', description: 'Inserción de dispositivo anticonceptivo (intrauterino)' },
  { code: 'Z30.5', description: 'Supervisión del uso de dispositivo anticonceptivo (intrauterino)' },
  // Embarazo y puerperio
  { code: 'Z32.1', description: 'Embarazo confirmado' },
  { code: 'Z33', description: 'Estado de embarazo, incidental' },
  { code: 'Z34.0', description: 'Supervisión de primer embarazo normal' },
  { code: 'Z34.8', description: 'Supervisión de otros embarazos normales' },
  { code: 'Z35.9', description: 'Supervisión de embarazo de alto riesgo, sin otra especificación' },
  { code: 'Z36.3', description: 'Pesquisa prenatal de malformaciones usando ultrasonido' },
  { code: 'Z39.1', description: 'Atención y examen de madre en período de lactancia' },
  { code: 'Z39.2', description: 'Seguimiento postparto, de rutina' },
  { code: 'O03.9', description: 'Aborto espontáneo completo o no especificado, sin complicación' },
  { code: 'O13', description: 'Hipertensión gestacional sin proteinuria significativa' },
  { code: 'O14.9', description: 'Preeclampsia, no especificada' },
  { code: 'O20.0', description: 'Amenaza de aborto' },
  { code: 'O21.0', description: 'Hiperemesis gravídica leve' },
  { code: 'O23.4', description: 'Infección no especificada de las vías urinarias en el embarazo' },
  { code: 'O24.4', description: 'Diabetes mellitus que se origina con el embarazo' },
  { code: 'O34.2', description: 'Atención materna por cicatriz uterina debida a cirugía previa' },
  { code: 'O36.5', description: 'Atención materna por déficit del crecimiento fetal' },
  { code: 'O42.9', description: 'Ruptura prematura de las membranas, sin otra especificación' },
  { code: 'O47.0', description: 'Falso trabajo de parto antes de las 37 semanas de gestación' },
  { code: 'O48', description: 'Embarazo prolongado' },
  { code: 'O60.0', description: 'Trabajo de parto prematuro sin parto' },
  { code: 'O72.1', description: 'Otras hemorragias postparto inmediatas' },
  { code: 'O80.0', description: 'Parto único espontáneo, presentación cefálica de vértice' },
  { code: 'O82.0', description: 'Parto por cesárea electiva' },
  { code: 'O86.0', description: 'Infección de herida quirúrgica obstétrica' },
  { code: 'O91.2', description: 'Mastitis no purulenta asociada con el parto' },
  { code: 'O99.0', description: 'Anemia que complica el embarazo, el parto y el puerperio' },
  // Ginecología
  { code: 'A59.0', description: 'Tricomoniasis urogenital' },
  { code: 'A63.0', description: 'Verrugas (venéreas) anogenitales' },
  { code: 'B37.3', description: 'Candidiasis de la vulva y de la vagina' },
  { code: 'B97.7', description: 'Papilomavirus como causa de enfermedades' },
  { code: 'D25.9', description: 'Leiomioma del útero, sin otra especificación' },
  { code: 'E28.2', description: 'Síndrome de ovario poliquístico' },
  { code: 'N39.0', description: 'Infección de vías urinarias, sitio no especificado' },
  { code: 'N39.3', description: 'Incontinencia urinaria por tensión' },
  { code: 'N60.1', description: 'Mastopatía quística difusa' },
  { code: 'N64.4', description: 'Mastodinia' },
  { code: 'N72', description: 'Enfermedad inflamatoria del cuello uterino (cervicitis)' },
  { code: 'N73.9', description: 'Enfermedad inflamatoria pélvica femenina, no especificada' },
  { code: 'N75.0', description: 'Quiste de la glándula de Bartholin' },
  { code: 'N76.0', description: 'Vaginitis aguda' },
  { code: 'N80.9', description: 'Endometriosis, no especificada' },
  { code: 'N81.2', description: 'Prolapso uterovaginal incompleto' },
  { code: 'N83.2', description: 'Otros quistes ováricos y los no especificados' },
  { code: 'N84.0', description: 'Pólipo del cuerpo del útero' },
  { code: 'N84.1', description: 'Pólipo del cuello del útero' },
  { code: 'N85.0', description: 'Hiperplasia glandular del endometrio' },
  { code: 'N87.0', description: 'Displasia cervical leve (NIC I)' },
  { code: 'N87.1', description: 'Displasia cervical moderada (NIC II)' },
  { code: 'N87.2', description: 'Displasia cervical severa' },
  { code: 'N91.2', description: 'Amenorrea, sin otra especificación' },
  { code: 'N92.0', description: 'Menstruación excesiva y frecuente con ciclo regular' },
  { code: 'N92.6', description: 'Menstruación irregular, no especificada' },
  { code: 'N93.9', description: 'Hemorragia vaginal y uterina anormal, no especificada' },
  { code: 'N94.3', description: 'Síndrome de tensión premenstrual' },
  { code: 'N94.6', description: 'Dismenorrea, no especificada' },
  { code: 'N95.0', description: 'Hemorragia postmenopáusica' },
  { code: 'N95.1', description: 'Estados menopáusicos y climatéricos femeninos' },
  { code: 'N97.9', description: 'Infertilidad femenina, no especificada' },
  { code: 'R10.2', description: 'Dolor pélvico y perineal' },
  { code: 'R87.6', description: 'Hallazgos citológicos anormales en especímenes de órganos genitales femeninos' },
];

/** Busca por código o por palabras de la descripción (sin tildes). */
export function searchCie10(query: string, limit = 8): Diagnosis[] {
  const normalize = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  return CIE10_FRECUENTES.filter((dx) => {
    const haystack = normalize(`${dx.code} ${dx.description}`);
    return terms.every((term) => haystack.includes(term));
  }).slice(0, limit);
}

export const MEDICAMENTOS_SUGERIDOS: string[] = [
  'Ácido fólico 1 mg tabletas',
  'Ácido fólico 5 mg tabletas',
  'Sulfato ferroso 300 mg tabletas',
  'Hierro polimaltosado 100 mg tabletas',
  'Calcio 600 mg + vitamina D 400 UI tabletas',
  'Multivitamínico prenatal cápsulas',
  'Paracetamol 500 mg tabletas',
  'Ibuprofeno 400 mg tabletas',
  'Naproxeno 550 mg tabletas',
  'Butilescopolamina 10 mg tabletas',
  'Metronidazol 500 mg tabletas',
  'Metronidazol 500 mg óvulos vaginales',
  'Clotrimazol 1% crema vaginal',
  'Clotrimazol 100 mg óvulos vaginales',
  'Fluconazol 150 mg cápsulas',
  'Nitrofurantoína 100 mg cápsulas',
  'Cefalexina 500 mg cápsulas',
  'Fosfomicina 3 g sobres',
  'Amoxicilina 500 mg cápsulas',
  'Azitromicina 500 mg tabletas',
  'Doxiciclina 100 mg tabletas',
  'Progesterona micronizada 200 mg cápsulas',
  'Didrogesterona 10 mg tabletas',
  'Dimenhidrinato 50 mg tabletas',
  'Metoclopramida 10 mg tabletas',
  'Omeprazol 20 mg cápsulas',
  'Ácido acetilsalicílico 100 mg tabletas',
  'Alfametildopa 250 mg tabletas',
  'Nifedipino 10 mg cápsulas',
  'Metformina 850 mg tabletas',
  'Ácido tranexámico 500 mg tabletas',
  'Levonorgestrel 1,5 mg tabletas',
  'Medroxiprogesterona 150 mg/ml inyectable',
];

export const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
