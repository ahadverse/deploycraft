import Image, { type StaticImageData } from 'next/image';
import { Section } from './parts';
import bandwidthDark from './shots/bandwidth-dark.webp';
import bandwidthLight from './shots/bandwidth-light.webp';
import projectsDark from './shots/projects-dark.webp';
import projectsLight from './shots/projects-light.webp';
import stepsDark from './shots/steps-dark.webp';
import stepsLight from './shots/steps-light.webp';
import timelineDark from './shots/timeline-dark.webp';
import timelineLight from './shots/timeline-light.webp';
import variablesDark from './shots/variables-dark.webp';
import variablesLight from './shots/variables-light.webp';

interface Screen {
  title: string;
  text: string;
  alt: string;
  light: StaticImageData;
  dark: StaticImageData;
}

const screens: Screen[] = [
  {
    title: 'Set up in one page',
    text: 'Pick a branch, paste your .env file, and press Deploy.',
    alt: 'The new project form with three environment variables and the Deploy button',
    light: variablesLight,
    dark: variablesDark,
  },
  {
    title: 'Watch every step',
    text: 'From clone to clean up, with the time each step took.',
    alt: 'The eight steps of a deployment, each finished with a green check',
    light: stepsLight,
    dark: stepsDark,
  },
  {
    title: 'See what your sites use',
    text: 'Bandwidth, CPU and memory for each day.',
    alt: 'A bar chart of the bandwidth sent to visitors on each day of the month',
    light: bandwidthLight,
    dark: bandwidthDark,
  },
  {
    title: 'Follow an incident',
    text: 'Who did what, and when, until it was solved.',
    alt: 'The timeline of an incident, from its report to its solution',
    light: timelineLight,
    dark: timelineDark,
  },
];

/** The picture that matches the theme. The other one is not shown, so it is not downloaded. */
function Shot({
  alt,
  light,
  dark,
  className = '',
}: Omit<Screen, 'title' | 'text'> & { className?: string }) {
  return (
    <>
      <Image
        unoptimized
        src={light}
        alt={alt}
        className={`h-auto w-full dark:hidden ${className}`}
      />
      <Image
        unoptimized
        src={dark}
        alt={alt}
        className={`hidden h-auto w-full dark:block ${className}`}
      />
    </>
  );
}

/** Pictures of the app itself, taken with demo data. */
export function Screens() {
  return (
    <Section
      id="screens"
      eyebrow="The app"
      title="Take a look inside"
      text="All your sites on one page, each with its address, its state and a picture of it."
    >
      <div className="reveal overflow-hidden rounded-xl border bg-card shadow-xl shadow-primary/10">
        <div className="flex items-center gap-1.5 border-b px-4 py-3" aria-hidden>
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
          <span className="size-2.5 rounded-full bg-border" />
        </div>
        {/* A phone shows the part with the sites, large enough to see. */}
        <Shot
          alt="The projects page with three live sites: a shop, a documentation site and a landing page"
          light={projectsLight}
          dark={projectsDark}
          className="object-[52%_50%] max-sm:aspect-4/3 max-sm:object-cover"
        />
      </div>

      <ul className="reveal-each mt-10 grid gap-x-8 gap-y-10 md:grid-cols-2">
        {screens.map(({ title, text, ...shot }) => (
          <li key={title}>
            <div className="lift overflow-hidden rounded-xl border bg-card shadow-sm hover:border-brand/40">
              <Shot {...shot} />
            </div>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
