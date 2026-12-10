import { LINKS, NAVIGATION } from '../constants/links';
import { Facebook, Instagram, Lock, Mail } from 'lucide-react';
import { CookieSettingsButton } from './Analytics';

const Footer = () => {
    return (
        <footer className="bg-gray-900 text-white pt-24 pb-12">
            <div className="section-container">

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16 border-b border-gray-800 pb-12">

                    <div className="space-y-6">
                        <h3 className="font-display text-2xl font-semibold text-[#F48FB1]">Dr. Álex Criollo R.</h3>
                        <p className="text-gray-400 leading-relaxed">
                            Ginecólogo y obstetra en Ambato. Cuidando tu salud femenina con experiencia, tecnología y empatía.
                        </p>
                        <div className="flex space-x-4">
                            <a href={LINKS.social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="p-2 bg-gray-800 rounded-full hover:bg-[#6A4C93] transition-colors">
                                <Facebook size={20} />
                            </a>
                            <a href={LINKS.social.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="p-2 bg-gray-800 rounded-full hover:bg-[#F48FB1] transition-colors">
                                <Instagram size={20} />
                            </a>
                            <a href={`mailto:${LINKS.email}`} aria-label="Correo" className="p-2 bg-gray-800 rounded-full hover:bg-[#2A9D8F] transition-colors">
                                <Mail size={20} />
                            </a>
                        </div>
                    </div>

                    <div>
                        <h4 className="text-lg font-bold mb-6">Enlaces Rápidos</h4>
                        <ul className="space-y-4">
                            {NAVIGATION.map((item) => (
                                <li key={item.name}>
                                    <a href={item.href} className="text-gray-400 hover:text-white transition-colors hover:translate-x-1 inline-block">
                                        {item.name}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-lg font-bold mb-6">Legal</h4>
                        <ul className="space-y-4 text-gray-400">
                            <li><a href="/privacidad" className="hover:text-white transition-colors">Política de Privacidad</a></li>
                            <li><CookieSettingsButton className="hover:text-white transition-colors" /></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="text-lg font-bold mb-6">Contacto</h4>
                        <ul className="space-y-4 text-gray-400">
                            <li className="flex items-start">
                                <span className="block text-white font-medium mr-2">Dirección:</span>
                                {LINKS.address}
                            </li>
                            <li className="flex items-start">
                                <span className="block text-white font-medium mr-2">Teléfono:</span>
                                099 269 6599
                            </li>
                            <li className="flex items-start">
                                <span className="block text-white font-medium mr-2">Email:</span>
                                <a href={`mailto:${LINKS.email}`} className="hover:text-white transition-colors break-all">{LINKS.email}</a>
                            </li>
                        </ul>
                    </div>

                </div>

                <div className="flex flex-col items-center justify-between gap-3 text-sm text-gray-600 sm:flex-row">
                    <p>&copy; {new Date().getFullYear()} Dr. Álex Criollo R. - Todos los derechos reservados.</p>
                    {/* Acceso discreto al sistema del consultorio */}
                    <a
                        href="/admin/login"
                        rel="nofollow"
                        className="inline-flex items-center gap-1 text-xs text-gray-700 transition-colors hover:text-gray-400"
                    >
                        <Lock size={11} aria-hidden="true" /> Acceso médico
                    </a>
                </div>

            </div>
        </footer>
    );
};

export default Footer;
