import { Button } from '@deploycraft/ui';
import { Rocket } from 'lucide-react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/theme-toggle';
import { navLinks } from './content';
import { Container } from './parts';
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

function Brand() {
  return (
    <span className="flex items-center gap-2 font-semibold">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Rocket className="size-4" aria-hidden />
      </span>
      DeployCraft
    </span>
  );
}

function NavLinks() {
  return navLinks.map((link) => (
    <a key={link.href} href={link.href} className="text-muted-foreground hover:text-foreground">
      {link.label}
    </a>
  ));
}

/** The home page a visitor sees at "/". A signed-in user gets the overview there instead. */
export function LandingPage() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b bg-background/90 backdrop-blur">
        <Container className="flex h-14 items-center justify-between gap-4">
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

      <footer className="border-t py-10">
        <Container className="flex flex-wrap items-center justify-between gap-6 text-sm">
          <Brand />
          <nav className="flex flex-wrap items-center gap-6">
            <NavLinks />
            <Link href="/login" className="text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
          </nav>
        </Container>
      </footer>
    </>
  );
}
