import { Button } from '@deploycraft/ui';
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { ThemeToggle } from '@/components/theme-toggle';
import { navLinks } from './content';
import { Container } from './parts';
import { Screens } from './screens';
import {
  Analytics,
  Audit,
  Automation,
  CallToAction,
  Deployments,
  Domains,
  Environments,
  Faq,
  Hero,
  HowItWorks,
  Incidents,
  Pipeline,
  Releases,
} from './sections';

function NavLinks() {
  return navLinks.map((link) => (
    <a
      key={link.href}
      href={link.href}
      className="relative text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-brand after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100"
    >
      {link.label}
    </a>
  ));
}

/** The home page a visitor sees at "/". A signed-in user gets the overview there instead. */
export function LandingPage() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <Container className="flex h-16 items-center justify-between gap-4">
          <Brand />
          <nav className="hidden items-center gap-6 text-sm md:flex">
            <NavLinks />
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button size="sm" render={<Link href="/login" />}>
              Sign in
            </Button>
          </div>
        </Container>
      </header>

      <main>
        <Hero />
        <Screens />
        <HowItWorks />
        <Pipeline />
        <Deployments />
        <Environments />
        <Domains />
        <Releases />
        <Incidents />
        <Analytics />
        <Automation />
        <Audit />
        <Faq />
        <CallToAction />
      </main>

      <footer className="dark border-t bg-background py-10 text-foreground">
        <Container className="flex flex-wrap items-center justify-between gap-6 text-sm">
          <Brand />
          <nav className="flex flex-wrap items-center gap-6">
            <NavLinks />
            <Link
              href="/login"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
          </nav>
        </Container>
      </footer>
    </>
  );
}
