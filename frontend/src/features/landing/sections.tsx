import { Badge, Button } from '@deploycraft/ui';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import {
  auditFeatures,
  automation,
  deploymentFeatures,
  domainFeatures,
  doraMetrics,
  environmentFeatures,
  incidentStates,
  pipeline,
  questions,
  releaseChecklist,
  severities,
  steps,
} from './content';
import { DeployDemo } from './deploy-demo';
import { Container, FeatureGrid, Panel, Section } from './parts';

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden py-16 sm:py-24">
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="hero-grid absolute inset-0" />
        <div className="drift absolute -top-32 -left-24 size-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="drift absolute -right-24 -bottom-40 size-112 rounded-full bg-brand/15 blur-3xl [animation-delay:-7s]" />
      </div>
      <Container className="grid items-center gap-12 lg:grid-cols-2">
        <div className="stagger space-y-6">
          <Badge variant="outline">Self-hosted deployment platform</Badge>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Push to GitHub. Your site is live.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            DeployCraft builds your site or Node app, puts it on its own HTTPS address, and keeps
            track of every release and incident that follows.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" render={<Link href="/login" />}>
              Get started
              <ArrowRight className="transition-transform group-hover/button:translate-x-1" />
            </Button>
            <Button size="lg" variant="outline" render={<a href="#how" />}>
              See how it works
            </Button>
          </div>
        </div>
        <div className="stagger">
          <DeployDemo />
        </div>
      </Container>
    </section>
  );
}

export function HowItWorks() {
  return (
    <Section
      id="how"
      muted
      eyebrow="How it works"
      title="Three steps to a live site"
      text="Set a project up once. After that, pushing your code is the whole job."
    >
      <ol className="reveal-each grid gap-6 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title}>
            <div className="lift h-full space-y-3 rounded-xl border bg-card p-6 hover:border-brand/40">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
                {index + 1}
              </span>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function Pipeline() {
  return (
    <Section
      eyebrow="The pipeline"
      title="Every deployment, step by step"
      text="Each step is shown as it runs. If one fails, the site you already have stays up."
    >
      <ol className="reveal grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {pipeline.map((step, index) => (
          <li
            key={step.name}
            className="space-y-1.5 bg-card p-5 transition-colors duration-300 hover:bg-accent"
          >
            <p className="font-mono text-xs text-muted-foreground">
              {String(index + 1).padStart(2, '0')}
            </p>
            <h3 className="text-sm font-semibold">{step.name}</h3>
            <p className="text-sm text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function Deployments() {
  return (
    <Section
      id="features"
      muted
      eyebrow="Deployments"
      title="Stay in control of what ships"
      text="See what is being built, stop it, run it again, or go back."
    >
      <FeatureGrid items={deploymentFeatures} />
    </Section>
  );
}

export function Environments() {
  return (
    <Section
      eyebrow="Environments and variables"
      title="Production and staging, kept apart"
      text="Every environment has its own branch, its own variables and its own status."
    >
      <FeatureGrid items={environmentFeatures} />
    </Section>
  );
}

export function Domains() {
  return (
    <Section
      muted
      eyebrow="Domains and HTTPS"
      title="Your address, secured"
      text="Start on a platform subdomain and move to your own domain when you are ready."
    >
      <div className="grid gap-8 lg:grid-cols-2">
        <FeatureGrid items={domainFeatures} className="content-start sm:grid-cols-1" />
        <div className="reveal">
          <Panel title="Example DNS records">
            <dl className="space-y-3 font-mono text-xs">
              {[
                ['CNAME', 'www', 'my-site.your-domain.com'],
                ['TXT', '_deploycraft', 'verification value'],
              ].map(([type, name, value]) => (
                <div key={type} className="grid grid-cols-[4rem_7rem_1fr] gap-2">
                  <dt className="font-semibold">{type}</dt>
                  <dd>{name}</dd>
                  <dd className="truncate text-muted-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
    </Section>
  );
}

export function Releases() {
  return (
    <Section
      eyebrow="Releases"
      title="Know what went out, and when"
      text="Group deployments into a versioned release with a title, a tag and notes. Publish it and it joins the changelog."
    >
      <div className="reveal max-w-xl">
        <Panel title="Release v1.4.0 · checklist">
          <ul className="space-y-2.5">
            {releaseChecklist.map((item) => (
              <li key={item} className="flex items-center gap-3 text-sm">
                <Check className="size-4" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Section>
  );
}

export function Incidents() {
  return (
    <Section
      muted
      eyebrow="Incidents"
      title="When something breaks, write it down"
      text="Keep a timeline, finish with a post-mortem, and trace the incident back to the release and deployment behind it."
    >
      <ul className="reveal-each grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {severities.map((severity) => (
          <li key={severity.name}>
            <div className="lift h-full rounded-xl border bg-card p-5 hover:border-brand/40">
              <p className="font-mono text-sm font-semibold">{severity.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{severity.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <ol className="reveal mt-6 flex flex-wrap items-center gap-2">
        {incidentStates.map((state, index) => (
          <li key={state} className="flex items-center gap-2">
            {index > 0 && <ArrowRight className="size-3 text-muted-foreground" aria-hidden />}
            <Badge variant="outline">{state}</Badge>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function Analytics() {
  return (
    <Section
      id="analytics"
      eyebrow="Analytics"
      title="The four DORA metrics"
      text="Worked out from your own deployments and incidents, for the dates and environments you choose."
    >
      <ul className="reveal-each grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {doraMetrics.map((metric) => (
          <li key={metric.name}>
            <div className="lift h-full space-y-2 rounded-xl border bg-card p-5 hover:border-brand/40">
              <h3 className="text-sm font-semibold">{metric.name}</h3>
              <p className="text-sm text-muted-foreground">{metric.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Automation() {
  return (
    <Section
      muted
      eyebrow="Automation"
      title="Jobs that run, alerts that arrive"
      text="Schedule the small recurring work and hear about failures without watching a dashboard."
    >
      <FeatureGrid items={automation} />
    </Section>
  );
}

export function Audit() {
  return (
    <Section
      eyebrow="Audit log"
      title="A record you can trust"
      text="Changes are written down as they happen, and the chain shows if the record was touched."
    >
      <FeatureGrid items={auditFeatures} />
    </Section>
  );
}

export function Faq() {
  return (
    <Section
      id="faq"
      muted
      eyebrow="FAQ"
      title="Before you start"
      text="Short answers to the questions that decide whether this fits your project."
    >
      <div className="reveal max-w-3xl divide-y rounded-xl border bg-card">
        {questions.map((item) => (
          <details key={item.question} className="faq px-5 py-4">
            <summary className="flex items-center justify-between gap-3 text-sm font-medium transition-colors hover:text-brand">
              {item.question}
              <ChevronDown
                className="faq-arrow size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
            </summary>
            <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

export function CallToAction() {
  return (
    <section className="bg-linear-to-br from-primary to-indigo-800 py-20 text-primary-foreground">
      <Container className="reveal-each flex flex-col items-center gap-5 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">Ship your next change with a push</h2>
        <p className="max-w-xl text-primary-foreground/85">
          Sign in, pick a repository, and see it online.
        </p>
        <Button
          size="lg"
          className="bg-white text-indigo-700 hover:bg-white/90"
          render={<Link href="/login" />}
        >
          Sign in to DeployCraft
          <ArrowRight className="transition-transform group-hover/button:translate-x-1" />
        </Button>
      </Container>
    </section>
  );
}
