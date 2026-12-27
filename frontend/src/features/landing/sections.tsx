import { Badge, Button } from '@deploycraft/ui';
import { ArrowRight, Check } from 'lucide-react';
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
import { Container, FeatureGrid, Panel, Section } from './parts';

export function Hero() {
  return (
    <section className="py-16 sm:py-24">
      <Container className="grid items-center gap-12 lg:grid-cols-2">
        <div className="space-y-6">
          <Badge variant="outline">Self-hosted deployment platform</Badge>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Push to GitHub. Your site is live.
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            DeployCraft builds your site or Node app, puts it on its own HTTPS address, and keeps track
            of every release and incident that follows.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" render={<Link href="/login" />}>
              Get started
              <ArrowRight />
            </Button>
            <Button size="lg" variant="outline" render={<a href="#how" />}>
              See how it works
            </Button>
          </div>
        </div>
        <Panel title="main · production">
          <ul className="space-y-2.5">
            {pipeline.map((step) => (
              <li key={step.name} className="flex items-center gap-3 text-sm">
                <span className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-3" aria-hidden />
                </span>
                {step.name}
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t pt-3 font-mono text-xs text-muted-foreground">
            Live at https://my-site.your-domain.com
          </p>
        </Panel>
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
      <ol className="grid gap-6 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="space-y-3 rounded-xl border bg-card p-6">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <h3 className="font-semibold">{step.title}</h3>
            <p className="text-sm text-muted-foreground">{step.text}</p>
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
      <ol className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {pipeline.map((step, index) => (
          <li key={step.name} className="space-y-1.5 bg-card p-5">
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
      <div className="max-w-xl">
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
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {severities.map((severity) => (
          <li key={severity.name} className="rounded-xl border bg-card p-5">
            <p className="font-mono text-sm font-semibold">{severity.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{severity.text}</p>
          </li>
        ))}
      </ul>
      <ol className="mt-6 flex flex-wrap items-center gap-2">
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
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {doraMetrics.map((metric) => (
          <li key={metric.name} className="space-y-2 rounded-xl border bg-card p-5">
            <h3 className="text-sm font-semibold">{metric.name}</h3>
            <p className="text-sm text-muted-foreground">{metric.text}</p>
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
      <div className="max-w-3xl divide-y rounded-xl border bg-card">
        {questions.map((item) => (
          <details key={item.question} className="group px-5 py-4">
            <summary className="cursor-pointer text-sm font-medium">{item.question}</summary>
            <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}

export function CallToAction() {
  return (
    <section className="border-t py-20">
      <Container className="flex flex-col items-center gap-5 text-center">
        <h2 className="text-3xl font-semibold tracking-tight">Ship your next change with a push</h2>
        <p className="max-w-xl text-muted-foreground">
          Sign in, pick a repository, and see it online.
        </p>
        <Button size="lg" render={<Link href="/login" />}>
          Sign in to DeployCraft
          <ArrowRight />
        </Button>
      </Container>
    </section>
  );
}
