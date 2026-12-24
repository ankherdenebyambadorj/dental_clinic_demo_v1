import type { Clinic } from '../clinic/useClinic';
import { DoctorsPage, PricingPage, ServicesPage } from './CatalogPages';
import { ArticlePage, BlogPage, FaqPage } from './ContentPages';
import { HomePage } from './HomePage';
import { pick, LangProvider, useLang } from './i18n';
import { AboutPage, ResultsPage } from './InfoPages';
import { ContactPage, NotFoundPage } from './ContactPage';
import { DoctorPage, ServicePage } from './DetailPages';
import { routeOf } from './pages';
import { SiteShell } from './SiteFrame';
import { useSiteData } from './useSiteData';

/** The clinic's public website. Clinic details and lists come from the server, never from code. */
export function SiteApp({ clinic }: { clinic: Clinic }) {
  return (
    <LangProvider enabled={clinic.englishEnabled}>
      <SitePages clinic={clinic} />
    </LangProvider>
  );
}

function SitePages({ clinic: original }: { clinic: Clinic }) {
  const route = routeOf(window.location.pathname);
  const page = route.page;
  const data = useSiteData();
  const { lang } = useLang();
  // In English the clinic's English name and address are shown when the admin entered them.
  const clinic = {
    ...original,
    name: pick(lang, original.name, original.nameEn),
    address: pick(lang, original.address, original.addressEn),
  };

  return (
    <SiteShell
      clinic={clinic}
      active={page === 'not-found' ? null : page}
      services={data.options?.services ?? []}
      stickyBook
    >
      {page === 'home' && <HomePage clinic={clinic} data={data} />}
      {page === 'about' && <AboutPage clinic={clinic} data={data} />}
      {page === 'services' && !route.id && <ServicesPage data={data} />}
      {page === 'services' && route.id && <ServicePage id={route.id} data={data} />}
      {page === 'doctors' && !route.id && <DoctorsPage data={data} />}
      {page === 'doctors' && route.id && <DoctorPage id={route.id} data={data} />}
      {page === 'pricing' && <PricingPage data={data} />}
      {page === 'results' && <ResultsPage />}
      {page === 'contact' && <ContactPage clinic={clinic} />}
      {page === 'faq' && <FaqPage />}
      {route.page === 'blog' && !route.slug && <BlogPage clinicName={clinic.name} />}
      {route.page === 'blog' && route.slug && <ArticlePage slug={route.slug} clinicName={clinic.name} />}
      {page === 'not-found' && <NotFoundPage />}
    </SiteShell>
  );
}
