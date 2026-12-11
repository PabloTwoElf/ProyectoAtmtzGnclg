import {
    Stethoscope,
    Baby,
    HeartPulse,
    Hospital,
    Microscope
} from 'lucide-react';

// Los mismos cinco servicios que se reservan en línea (tabla services de Supabase)
export const SERVICES = [
    {
        title: "Control Prenatal: Embarazo Normal y de Alto Riesgo",
        description: "Seguimiento completo del embarazo, también cuando es de alto riesgo, para cuidar tu salud y la de tu bebé hasta el parto.",
        icon: HeartPulse,
        colorAccent: "text-teal-600",
        bgAccent: "bg-teal-50",
        bullets: ["Embarazo normal", "Embarazo de alto riesgo", "Seguimiento hasta el parto"],
        category: "Obstetricia"
    },
    {
        title: "Consulta Ginecológica",
        description: "Valoración ginecológica completa y acompañamiento en cada etapa de tu vida.",
        icon: Stethoscope,
        colorAccent: "text-purple-500",
        bgAccent: "bg-purple-50",
        bullets: ["Control preventivo de mama", "Menopausia", "Planificación familiar"],
        category: "Ginecología"
    },
    {
        title: "Papanicolaou y Colposcopía",
        description: "Detección temprana y tratamiento especializado para prevenir el cáncer de cuello uterino.",
        icon: Microscope,
        colorAccent: "text-pink-500",
        bgAccent: "bg-pink-50",
        bullets: ["Papanicolaou", "Colposcopía", "Biopsia"],
        category: "Prevención"
    },
    {
        title: "Cirugía Ginecológica",
        description: "Valoración y planificación de tu cirugía ginecológica, con convenios con hospitales privados en Ambato.",
        icon: Hospital,
        colorAccent: "text-rose-500",
        bgAccent: "bg-rose-50",
        bullets: ["Miomatosis uterina", "Valoración prequirúrgica", "Convenios con hospitales privados"],
        category: "Cirugía"
    },
    {
        title: "Valoración para Parto y Cesárea",
        description: "Planificamos juntos un parto normal o una cesárea humanizada: tu pareja o un familiar puede acompañarte.",
        icon: Baby,
        colorAccent: "text-blue-500",
        bgAccent: "bg-blue-50",
        bullets: ["Parto normal", "Cesárea humanizada", "Acompañamiento de tu pareja o un familiar"],
        category: "Obstetricia"
    },
];

export const SERVICE_FILTERS = ["Todos", "Obstetricia", "Ginecología", "Prevención", "Cirugía"];
