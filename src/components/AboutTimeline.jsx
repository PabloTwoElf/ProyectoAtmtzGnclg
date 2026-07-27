import { Award, CheckCircle2, BadgeCheck, GraduationCap, Stethoscope, ArrowRight } from 'lucide-react';
import { TIMELINE_DATA } from '../constants/timeline';

import ProfilePic from '../styles/Fotos/perfil/2p.jpeg';

const specialistSince = Number(
    TIMELINE_DATA.find((t) => t.title.toLowerCase().includes('especialista'))?.year
);
const yearsAsSpecialist = specialistSince
    ? new Date().getFullYear() - specialistSince
    : null;

const degree = TIMELINE_DATA.find((t) => t.title.toLowerCase().includes('cirujano'));
const specialty = TIMELINE_DATA.find((t) => t.title.toLowerCase().includes('especialista'));

const AboutTimeline = () => {
    // Variables para ajustar el tamaño de la imagen de perfil
    const heightMobile = "h-[250px]";
    const widthMobile = "w-[250px]";
    const heightDesktop = "sm:h-[380px]";
    const widthDesktop = "sm:w-[380px]";

    // TikTok Link
    const tiktokLink = "http://tiktok.com/@dr.alexcriollo.go";

    return (
        <section id="sobre-mi" className="py-24 bg-white relative overflow-hidden">
            {/* Background Decoration */}
            <div className="absolute top-0 right-0 w-96 h-96 bg-[#F3E5F5]/60 blob-shape blur-3xl opacity-60 translate-x-1/2 -translate-y-1/2"></div>
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-[#E0F2EF]/60 blob-shape blur-3xl opacity-60 -translate-x-1/2 translate-y-1/2"></div>

            <div className="section-container relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">

                    {/* Left Column: Information */}
                    <div className="order-2 lg:order-1 space-y-8 flex flex-col items-center text-center lg:items-start lg:text-left">

                        {/* Credibility Statement */}
                        <div className="inline-flex items-center space-x-2 bg-[#F3E5F5] border border-[#6A4C93]/10 rounded-full px-4 py-1.5">
                            <BadgeCheck className="w-5 h-5 text-[#6A4C93]" />
                            <span className="text-[#6A4C93] text-sm font-semibold tracking-wide">
                                {yearsAsSpecialist ? `+${yearsAsSpecialist} años como especialista` : 'Amplia experiencia médica'}
                            </span>
                        </div>

                        {/* Name & Title */}
                        <div>
                            <h2 className="font-display text-4xl lg:text-5xl font-semibold text-gray-900 tracking-tight leading-tight text-balance">
                                Dr. Álex Javier <br />
                                <span className="text-[#6A4C93]">Criollo Rodríguez</span>
                            </h2>
                            <p className="mt-4 text-lg text-gray-600 leading-relaxed max-w-lg">
                                Dedicado exclusivamente a la Ginecología y Obstetricia, brindando atención integral y humana en cada etapa de la vida de la mujer.
                            </p>
                        </div>

                        {/* Academic Background */}
                        <div className="space-y-6 w-full">
                            <h3 className="text-xl font-semibold text-gray-800 flex items-center justify-center lg:justify-start gap-2">
                                <GraduationCap className="w-6 h-6 text-[#6A4C93]" />
                                Formación Académica
                            </h3>

                            <div className="grid gap-4">
                                {/* Degree 1 */}
                                <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow flex items-start gap-4 text-left">
                                    <div className="p-3 bg-[#F3E5F5] rounded-lg text-[#6A4C93] shrink-0">
                                        <Stethoscope size={24} />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-gray-900">Doctor en Medicina y Cirugía</h4>
                                        <p className="text-sm text-[#6A4C93] font-medium mb-1">Universidad Central del Ecuador{degree ? ` · ${degree.year}` : ''}</p>
                                        <p className="text-sm text-gray-500">Formación médica general completa y habilitación profesional.</p>
                                    </div>
                                </div>

                                {/* Degree 2 */}
                                <div className="bg-white border border-gray-100 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow flex items-start gap-4 text-left">
                                    <div className="p-3 bg-[#F3E5F5] rounded-lg text-[#6A4C93] shrink-0">
                                        <Award size={24} />
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-gray-900">Especialista en Ginecología y Obstetricia</h4>
                                        <p className="text-sm text-[#6A4C93] font-medium mb-1">Hospital Gineco-Obstétrico Isidro Ayora{specialty ? ` · ${specialty.year}` : ''}</p>
                                        <p className="text-sm text-gray-500">Formación especializada en salud femenina, embarazo y parto.</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* CTAs */}
                        <div className="flex flex-col sm:flex-row gap-4 pt-4">
                            <a
                                href="#contacto"
                                className="inline-flex justify-center items-center px-8 py-3.5 text-base font-semibold text-white bg-[#6A4C93] rounded-xl hover:bg-[#583C7E] transition-colors shadow-lg shadow-[#6A4C93]/20"
                            >
                                Agendar una cita
                            </a>
                            <a
                                href={tiktokLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex justify-center items-center px-8 py-3.5 text-base font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 hover:text-[#6A4C93] transition-colors"
                            >
                                Conocer más sobre el Dr.
                                <ArrowRight className="ml-2 w-4 h-4" />
                            </a>
                        </div>
                    </div>

                    {/* Right Column: Profile Image */}
                    <div className="order-1 lg:order-2 flex justify-center">
                        <div className="relative group">
                            {/* Decorative backdrop */}
                            <div className="absolute inset-0 bg-[#6A4C93]/5 rounded-full blur-2xl transform scale-110"></div>

                            <div className={`relative ${heightMobile} ${widthMobile} ${heightDesktop} ${widthDesktop} rounded-full border-8 border-white shadow-2xl overflow-hidden ring-1 ring-gray-100 mx-auto`}>
                                <img
                                    src={ProfilePic.src || ProfilePic}
                                    alt="Dr. Álex Criollo"
                                    className="w-full h-full object-cover object-top scale-110 transform group-hover:scale-115 transition-transform duration-700"
                                />
                            </div>

                            {/* Floating Badge */}
                            <div className="absolute bottom-4 right-0 lg:right-10 bg-white p-4 rounded-2xl shadow-xl border border-gray-50 animate-float hidden sm:block">
                                <div className="flex items-center gap-3">
                                    <div className="bg-[#E0F2EF] p-2 rounded-full">
                                        <CheckCircle2 className="w-5 h-5 text-[#2A9D8F]" />
                                    </div>
                                    <div>
                                        <p className="text-xs text-gray-500 font-medium">Estado</p>
                                        <p className="text-sm font-bold text-gray-800">Disponible</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </section>
    );
};

export default AboutTimeline;
