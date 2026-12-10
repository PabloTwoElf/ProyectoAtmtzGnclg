import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import TrustBar from '../components/TrustBar';
import AboutTimeline from '../components/AboutTimeline';
import Services from '../components/Services';
import Posts from '../components/Posts';
import AppointmentCTA from '../components/AppointmentCTA';
import Location from '../components/Location';
import Footer from '../components/Footer';
import type { Metadata } from 'next';

// Solo el canonical: un openGraph aquí reemplazaría entero el del layout (Next no los mezcla)
export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function HomePage() {
  return (
    <div className="font-sans text-gray-900 bg-white">
      <Navbar />
      <Hero />
      <TrustBar />
      <Services />
      <Posts />
      <AboutTimeline />
      <AppointmentCTA />
      <Location />
      <Footer />
    </div>
  );
}
