export const LINKS = {
    whatsapp: "https://wa.me/593992696599?text=Hola%20Dr.%20%C3%81lex%20Criollo%2C%20quiero%20agendar%20una%20cita.",
    phone: "tel:+593992696599",
    email: "alexcriollo.go@gmail.com",
    address: "Hospital Santa Inés, Consultorio 205 · Bolívar Sevilla y Alfredo Pareja Diezcanseco, Ambato",
    maps: "https://www.google.com/maps/dir/?api=1&destination=Hospital+Santa+In%C3%A9s+Ambato+Ecuador",
    mapsEmbed: "https://www.google.com/maps?q=Hospital+Santa+In%C3%A9s%2C+Bol%C3%ADvar+Sevilla+y+Alfredo+Pareja+Diezcanseco%2C+Ambato%2C+Ecuador&output=embed",
    social: {
        facebook: "https://www.facebook.com/share/1CLStronhJ/",
        instagram: "https://www.instagram.com/dr.alexcriollo?utm_source=qr&igsh=MW8yZmR4aG9uaXJrZA==",
    }
};

export const HOSPITAL = {
    name: "Hospital Santa Inés",
    office: "Consultorio 205",
    street: "Bolívar Sevilla y Alfredo Pareja Diezcanseco",
    city: "Ambato",
    plusCode: "P9M7+4C7, Ambato",
    phone: "(03) 241 1135",
    website: "https://sisantaines.com",
};

export const OFFICE_HOURS = [
    { days: "Lunes y Martes", time: "16h00 - 20h00" },
    { days: "Martes, Miércoles y Viernes", time: "08h00 - 11h00" },
    { days: "Sábado", time: "14h00 - 18h00" },
];

/**
 * Reserva en línea: se enciende sola cuando Vercel tiene las claves de Supabase (ver next.config.js).
 * Mientras no estén, los botones "Reservar cita" siguen yendo a WhatsApp.
 */
export const BOOKING_ONLINE = process.env.NEXT_PUBLIC_RESERVAS_ONLINE === '1';

export const BOOKING_LINK = BOOKING_ONLINE
    ? { href: '/reservar' }
    : { href: LINKS.whatsapp, target: '_blank', rel: 'noopener noreferrer' };

export const NAVIGATION = [
    { name: "Inicio", href: "#inicio" },
    { name: "Servicios", href: "#servicios" },
    { name: "Publicaciones", href: "#publicaciones" },
    { name: "Sobre mí", href: "#sobre-mi" },
    { name: "Ubicación", href: "#ubicacion" },
];
