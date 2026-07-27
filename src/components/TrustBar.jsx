import { ShieldCheck, GraduationCap, Users, Award } from 'lucide-react';
import { TIMELINE_DATA } from '../constants/timeline';

const specialistSince = Number(
    TIMELINE_DATA.find((t) => t.title.toLowerCase().includes('especialista'))?.year
);
const yearsAsSpecialist = specialistSince
    ? new Date().getFullYear() - specialistSince
    : null;

const STATS = [
    {
        icon: GraduationCap,
        label: 'Especialista en Ginecología y Obstetricia',
    },
    {
        icon: Award,
        label: yearsAsSpecialist ? `+${yearsAsSpecialist} años de práctica especializada` : 'Amplia práctica especializada',
    },
    {
        icon: Users,
        label: '+500 pacientes atendidas',
    },
    {
        icon: ShieldCheck,
        label: 'Registro Senescyt verificado',
    },
];

const TrustBar = () => {
    return (
        <section className="relative -mt-1 bg-white border-y border-gray-100">
            <div className="section-container py-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-4">
                    {STATS.map(({ icon: Icon, label }) => (
                        <div
                            key={label}
                            className="flex items-center gap-3 justify-center text-center lg:justify-start lg:text-left"
                        >
                            <div className="shrink-0 p-2.5 rounded-xl bg-[#F3E5F5] text-[#6A4C93]">
                                <Icon size={20} />
                            </div>
                            <p className="text-sm font-semibold text-gray-700 leading-snug">{label}</p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
};

export default TrustBar;
