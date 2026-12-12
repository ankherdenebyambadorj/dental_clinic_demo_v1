import type { Clinic } from '../clinic/useClinic';
import { DoctorsPage, PricingPage, ServicesPage } from './CatalogPages';
import { HomePage } from './HomePage';
import { AboutPage, ResultsPage } from './InfoPages';
import { ContactPage, NotFoundPage } from './ContactPage';
import { pageOf } from './pages';
import { SiteShell } from './SiteFrame';
import { useSiteData } from './useSiteData';

/** The clinic's public website. Clinic details and lists come from the server, never from code. */
export function SiteApp({ clinic }: { clinic: Clinic }) {
  const page = pageOf(window.location.pathname);
  const data = useSiteData();

  return (
    <SiteShell clinic={clinic} active={page === 'not-found' ? null : page}>
      {page === 'home' && <HomePage clinic={clinic} data={data} />}
      {page === 'about' && <AboutPage clinic={clinic} />}
      {page === 'services' && <ServicesPage data={data} />}
      {page === 'doctors' && <DoctorsPage data={data} />}
      {page === 'pricing' && <PricingPage data={data} />}
      {page === 'results' && <ResultsPage />}
      {page === 'contact' && <ContactPage clinic={clinic} />}
      {page === 'not-found' && <NotFoundPage />}
    </SiteShell>
  );
}
