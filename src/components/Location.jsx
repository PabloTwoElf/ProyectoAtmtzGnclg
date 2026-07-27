'use client';

import { useEffect, useRef, useState } from 'react';
import { LINKS, HOSPITAL, OFFICE_HOURS } from '../constants/links';
import { MapPin, Clock, Building2 } from 'lucide-react';

const Location = () => {
    const sectionRef = useRef(null);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const node = sectionRef.current;
        if (!node) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.2 }
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    return (
        <section id="ubicacion" ref={sectionRef} className="py-24 bg-white overflow-hidden">
            <div className="section-container">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">

                    <div className={`space-y-8 reveal-stagger ${isVisible ? 'is-visible' : ''}`}>
                        <div className="inline-block p-3 rounded-2xl bg-[#F3E5F5] text-[#6A4C93]">
                            <MapPin size={32} />
                        </div>
                        <h2 className="font-display text-4xl font-semibold text-gray-900 text-balance">Visítanos en nuestro consultorio</h2>
                        <p className="text-lg text-gray-600 leading-relaxed">
                            Atendemos en el <strong className="text-gray-900">{HOSPITAL.name}</strong>, uno de los centros médicos de referencia de Ambato, con instalaciones modernas y parqueadero para tu comodidad.
                        </p>

                        <div className="space-y-6">
                            <div className="group bg-gray-50 p-6 rounded-2xl border border-gray-100 flex items-start space-x-4 transition-all duration-500 hover:border-[#6A4C93]/30 hover:shadow-lg hover:-translate-y-0.5">
                                <div className="bg-white p-2 rounded-lg shadow-sm transition-transform duration-500 group-hover:scale-110">
                                    <Building2 className="text-[#6A4C93]" size={24} />
                                </div>
                                <div>
                                    <h4 className="font-bold text-gray-900">{HOSPITAL.name} · {HOSPITAL.office}</h4>
                                    <p className="text-gray-600">{HOSPITAL.street}, {HOSPITAL.city}</p>
                                </div>
                            </div>

                            <div className="group bg-gray-50 p-6 rounded-2xl border border-gray-100 flex items-start space-x-4 transition-all duration-500 hover:border-[#2A9D8F]/30 hover:shadow-lg hover:-translate-y-0.5">
                                <div className="bg-white p-2 rounded-lg shadow-sm transition-transform duration-500 group-hover:scale-110">
                                    <MapPin className="text-[#2A9D8F]" size={24} />
                                </div>
                                <div>
                                    <h4 className="font-bold text-gray-900">Dirección</h4>
                                    <p className="text-gray-600">{LINKS.address}</p>
                                </div>
                            </div>

                            <div className="group bg-gray-50 p-6 rounded-2xl border border-gray-100 flex items-start space-x-4 transition-all duration-500 hover:border-[#F48FB1]/40 hover:shadow-lg hover:-translate-y-0.5">
                                <div className="bg-white p-2 rounded-lg shadow-sm transition-transform duration-500 group-hover:scale-110">
                                    <Clock className="text-[#F48FB1]" size={24} />
                                </div>
                                <div className="w-full">
                                    <h4 className="font-bold text-gray-900">Horarios de Atención</h4>
                                    <div className="mt-3 space-y-2">
                                        {OFFICE_HOURS.map((slot) => (
                                            <div
                                                key={slot.days}
                                                className="flex items-center justify-between gap-4 bg-white rounded-lg px-3 py-2 shadow-sm"
                                            >
                                                <span className="text-sm font-medium text-gray-700">{slot.days}</span>
                                                <span className="text-sm font-semibold text-[#6A4C93] whitespace-nowrap">{slot.time}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <a
                            href={LINKS.maps}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block bg-[#6A4C93] text-white px-8 py-4 rounded-xl font-bold shadow-lg hover:bg-[#583C7E] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                        >
                            Cómo llegar
                        </a>
                    </div>

                    <div
                        className={`map-frame relative h-[500px] w-full bg-gray-200 rounded-3xl overflow-hidden shadow-2xl transition-all duration-1000 ease-out ${
                            isVisible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-8 scale-95'
                        }`}
                    >
                        <iframe
                            src={LINKS.mapsEmbed}
                            width="100%"
                            height="100%"
                            style={{ border: 0 }}
                            allowFullScreen=""
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                            title={`Ubicación · ${HOSPITAL.name}, Ambato`}
                            className="absolute inset-0 grayscale hover:grayscale-0 transition-all duration-700"
                        ></iframe>

                        {/* Overlay hint */}
                        <div className="absolute inset-0 bg-black/10 pointer-events-none"></div>

                        {/* Badge del hospital */}
                        <div className="absolute top-4 left-4 bg-white/95 backdrop-blur-sm px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 pointer-events-none">
                            <Building2 className="text-[#6A4C93]" size={18} />
                            <span className="text-sm font-semibold text-gray-800">{HOSPITAL.name} · {HOSPITAL.office}</span>
                        </div>
                    </div>

                </div>
            </div>
        </section>
    );
};

export default Location;
