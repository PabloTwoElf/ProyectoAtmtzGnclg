import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import TrustBar from '../components/TrustBar';
import AboutTimeline from '../components/AboutTimeline';
import Services from '../components/Services';
import Posts from '../components/Posts';
import AppointmentCTA from '../components/AppointmentCTA';
import Location from '../components/Location';
import Footer from '../components/Footer';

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
