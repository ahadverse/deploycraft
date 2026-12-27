'use client';

import { Button, Card, CardContent, cn, Input, Label } from '@deploycraft/ui';
import { useMutation } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createProject, type GithubRepo } from './api';
import { RepositoryStep } from './repository-step';

const STEPS = [
  { label: 'Repository', hint: 'Pick the GitHub repository to deploy.' },
  { label: 'Project', hint: 'Name the project and choose the branch that goes to production.' },
  {
    label: 'Build settings',
    hint: 'All optional: leave a field blank to use its default. The site is served as static files from the output directory.',
  },
] as const;

const EMPTY = {
  name: '',
  defaultBranch: 'main',
  framework: '',
  installCommand: '',
  buildCommand: '',
  outputDirectory: '',
  rootDirectory: '',
  nodeVersion: '',
};
type Values = typeof EMPTY;

export function ProjectNewForm() {
  // Next.js keeps a page and its state after you leave it. A half-filled form is worth keeping;
  // a finished one is not, so the next visit starts again at step 1.
  const [round, setRound] = useState(0);
  const finished = useRef(false);
  useLayoutEffect(
    () => () => {
      if (!finished.current) return;
      finished.current = false;
      setRound((n) => n + 1);
    },
    [],
  );

  return (
    <ProjectWizard
      key={round}
      onFinish={() => {
        finished.current = true;
      }}
    />
  );
}

function ProjectWizard({ onFinish }: { onFinish: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [repo, setRepo] = useState<GithubRepo | null>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const heading = useRef<HTMLHeadingElement>(null);

  const leave = (path: string) => {
    onFinish();
    router.push(path);
  };

  const create = useMutation({
    mutationFn: createProject,
    onSuccess: (project) => leave(`/projects/${project.id}`),
  });
  // Also after it is created, until the project's page opens.
  const busy = create.isPending || create.isSuccess;

  const goTo = (next: number) => {
    create.reset();
    flushSync(() => setStep(next));
    // The button that was pressed is gone: keyboard and screen reader users continue from here.
    heading.current?.focus();
  };

  const selectRepo = (next: GithubRepo) => {
    // Picking the same one again keeps what was typed in step 2.
    if (next.id === repo?.id) return;
    setRepo(next);
    setValues((old) => ({
      ...old,
      name: next.fullName.split('/')[1] ?? next.fullName,
      defaultBranch: next.defaultBranch || 'main',
    }));
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!repo || busy) return;
    if (step < STEPS.length - 1) {
      goTo(step + 1);
      return;
    }
    const optional = (value: string) => value.trim() || null;
    create.mutate({
      name: values.name.trim(),
      repoFullName: repo.fullName,
      defaultBranch: values.defaultBranch.trim(),
      framework: optional(values.framework),
      installCommand: optional(values.installCommand),
      buildCommand: optional(values.buildCommand),
      outputDirectory: optional(values.outputDirectory),
      rootDirectory: optional(values.rootDirectory),
      nodeVersion: optional(values.nodeVersion),
      envVars: [],
    });
  };

  const field = (key: keyof Values) => ({
    value: values[key],
    onChange: (value: string) => setValues((old) => ({ ...old, [key]: value })),
  });

  const current = STEPS[step] ?? STEPS[0];
  const isLast = step === STEPS.length - 1;
  const canContinue =
    step === 0 ? repo !== null : Boolean(values.name.trim() && values.defaultBranch.trim());

  const actions = (
    <div className="flex flex-wrap items-center gap-2 border-t pt-4">
      {step > 0 && (
        <Button variant="outline" disabled={busy} onClick={() => goTo(step - 1)}>
          Back
        </Button>
      )}
      <Button variant="ghost" disabled={busy} onClick={() => leave('/projects')}>
        Cancel
      </Button>
      {step === 0 ? (
        <Button className="ml-auto" disabled={!canContinue} onClick={() => goTo(1)}>
          Next
        </Button>
      ) : (
        <Button className="ml-auto" type="submit" disabled={!canContinue || busy}>
          {!isLast ? 'Next' : busy ? 'Creating…' : 'Create project'}
        </Button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">New project</h1>
      <Stepper current={step} disabled={busy} onSelect={goTo} />

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="space-y-1">
            <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
              <span className="sr-only">
                Step {step + 1} of {STEPS.length}:{' '}
              </span>
              {current.label}
            </h2>
            <p className="text-sm text-muted-foreground">{current.hint}</p>
          </div>

          {step === 0 ? (
            <>
              <RepositoryStep selected={repo} onSelect={selectRepo} />
              {actions}
            </>
          ) : (
            <form key={step} onSubmit={handleSubmit} className="space-y-4">
              <p className="rounded-md bg-muted px-3 py-2 text-sm break-words">
                <span className="font-medium">{repo?.fullName}</span>
                {isLast && (
                  <span className="text-muted-foreground">
                    {' '}
                    · {values.defaultBranch.trim()} → {values.name.trim()}
                  </span>
                )}
              </p>

              {isLast ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <Field
                    label="Framework"
                    placeholder="vite, astro…"
                    maxLength={50}
                    {...field('framework')}
                  />
                  <Field
                    label="Node version"
                    placeholder="24"
                    maxLength={20}
                    {...field('nodeVersion')}
                  />
                  <Field
                    label="Install command"
                    placeholder="npm ci"
                    maxLength={255}
                    {...field('installCommand')}
                  />
                  <Field
                    label="Build command"
                    placeholder="npm run build"
                    maxLength={255}
                    {...field('buildCommand')}
                  />
                  <Field
                    label="Output directory"
                    placeholder="dist"
                    maxLength={255}
                    hint="Vite and Astro write to dist. Create React App writes to build: enter that here."
                    {...field('outputDirectory')}
                  />
                  <Field
                    label="Root directory"
                    placeholder="apps/web"
                    maxLength={255}
                    hint="Only when the site is in a subfolder of the repository."
                    {...field('rootDirectory')}
                  />
                </div>
              ) : (
                <>
                  <Field label="Name" maxLength={100} required {...field('name')} />
                  <Field
                    label="Default branch"
                    maxLength={100}
                    required
                    {...field('defaultBranch')}
                  />
                </>
              )}

              {create.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {create.error.message}
                </p>
              )}
              {actions}
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface StepperProps {
  current: number;
  disabled: boolean;
  onSelect: (step: number) => void;
}

/** Where you are; a finished step takes you back to it. */
function Stepper({ current, disabled, onSelect }: StepperProps) {
  return (
    <ol className="grid grid-cols-3 gap-2 sm:gap-4">
      {STEPS.map(({ label }, index) => {
        const done = index < current;
        const active = index === current;
        const content: ReactNode = (
          <>
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium',
                (done || active) && 'border-primary bg-primary text-primary-foreground',
              )}
            >
              {done ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span className="min-w-0">{label}</span>
          </>
        );
        const box = cn(
          'flex w-full flex-col items-start gap-2 border-t-2 pt-3 text-left text-sm sm:flex-row sm:items-center',
          done || active ? 'border-primary' : 'border-border text-muted-foreground',
          active && 'font-medium',
        );
        return (
          <li key={label} aria-current={active ? 'step' : undefined}>
            {done ? (
              <button
                type="button"
                className={cn(box, 'cursor-pointer hover:underline disabled:cursor-default')}
                disabled={disabled}
                onClick={() => onSelect(index)}
              >
                {content}
              </button>
            ) : (
              <div className={box}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  hint?: string;
  placeholder?: string;
  required?: boolean;
}

function Field({ label, value, onChange, hint, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...input}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
