import { useDocumentTitle } from '@/shared/hooks';
import {
  CtaBand,
  Faq,
  Hero,
  Standards,
  Pricing,
  Process,
  Services,
  SiteFooter,
  SiteHeader,
  Stats,
  StatusSection,
  ToolsShowcase,
} from '@/widgets/landing';

export default function LandingPage() {
  useDocumentTitle('');
  return (
    <>
      <a href="#main" className="skip-link">
        К содержимому
      </a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Standards />
        <Services />
        <Stats />
        <Process />
        <ToolsShowcase />
        <StatusSection />
        <Pricing />
        <Faq />
        <CtaBand />
      </main>
      <SiteFooter />
    </>
  );
}
