'use client';

import { Button, Card, CardContent, cn } from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FolderGit2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { createDeployment } from '@/features/deployments';
import {
  createProject,
  detectGithubBuild,
  listGithubBranches,
  type CreateProjectInput,
  type GithubRepo,
} from './api';
import { BranchField, DetectedSettings, Field } from './project-step';
import { RepositoryStep } from './repository-step';
import {
  filledVariables,
  newVariable,
  VariablesStep,
  variablesError,
  type Variable,
} from './variables-step';

const STEPS = [
  { label: 'Repository', hint: 'Pick the GitHub repository to deploy.' },
  { label: 'Project', hint: 'Choose the branch. How to build it is found by itself.' },
  {
    label: 'Environment variables',
    hint: 'What your .env file has, e.g. DATABASE_URL. They are stored encrypted. No .env? Just deploy.',
  },
] as const;

const EMPTY = {
  name: '',
  defaultBranch: 'main',
  installCommand: '',
  buildCommand: '',
  outputDirectory: '',
  rootDirectory: '',
  nodeVersion: '',
};
type Values = typeof EMPTY;

/** Variables that end up in the browser anyway; every other one is kept secret. */
const isPublic = (key: string) => /^(NEXT_PUBLIC|NUXT_PUBLIC|PUBLIC|VITE|REACT_APP|GATSBY)_/.test(key);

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
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [repo, setRepo] = useState<GithubRepo | null>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const [variables, setVariables] = useState<Variable[]>(() => [newVariable()]);
  // The root directory once it is typed, so not every letter asks GitHub.
  const [root, setRoot] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  const leave = (path: string) => {
    onFinish();
    router.push(path);
  };

  // Where the first deployment, or what stops it, can be followed.
  const create = useMutation({
    meta: { inlineError: true },
    mutationFn: async (input: CreateProjectInput) => {
      const project = await createProject(input);
      try {
        const deployment = await createDeployment(project.id, project.environmentId);
        return `/deployments/${deployment.id}`;
      } catch (error) {
        toast.error(`The project is saved, but it did not deploy: ${(error as Error).message}`);
        return `/projects/${project.id}`;
      }
    },
    onSuccess: (path) => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      leave(path);
    },
  });
  // Also after it is created, until the project's page opens.
  const busy = create.isPending || create.isSuccess;

  const repoName = repo?.fullName ?? '';
  const branch = values.defaultBranch.trim();
  const branches = useQuery({
    queryKey: ['github-branches', repoName],
    queryFn: () => listGithubBranches(repoName),
    enabled: repo !== null,
    retry: false,
    meta: { inlineError: true },
  });
  const build = useQuery({
    queryKey: ['github-build', repoName, branch, root],
    queryFn: () => detectGithubBuild({ repo: repoName, branch, root }),
    enabled: repo !== null && branch !== '',
    retry: false,
    // Read again on the next visit: a push may have changed it.
    staleTime: 0,
    meta: { inlineError: true },
  });
  const infected = Boolean(build.data?.malware.length);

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
    setRoot('');
    setValues((old) => ({
      ...old,
      rootDirectory: '',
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
      defaultBranch: branch,
      framework: build.data?.framework ?? null,
      installCommand: optional(values.installCommand),
      buildCommand: optional(values.buildCommand),
      outputDirectory: optional(values.outputDirectory),
      rootDirectory: optional(values.rootDirectory),
      nodeVersion: optional(values.nodeVersion),
      envVars: filledVariables(variables).map(({ key, value }) => ({
        key,
        value,
        isSecret: value !== '' && !isPublic(key),
      })),
    });
  };

  const field = (key: keyof Values) => ({
    value: values[key],
    onChange: (value: string) => setValues((old) => ({ ...old, [key]: value })),
  });

  const current = STEPS[step] ?? STEPS[0];
  const isLast = step === STEPS.length - 1;
  const problem = isLast ? variablesError(variables) : null;
  const canContinue =
    step === 0
      ? repo !== null
      : step === 1
        ? Boolean(values.name.trim() && branch) && !infected
        : !problem && !infected;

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
          {!isLast ? 'Next' : busy ? 'Deploying…' : 'Deploy'}
        </Button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        icon={FolderGit2}
        back={{ href: '/projects', label: 'Projects' }}
        title="New project"
        description="Pick a repository and a branch, add its variables, and deploy."
      />
      <Stepper current={step} disabled={busy} onSelect={goTo} />

      <Card>
        <CardContent className="space-y-5">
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
                    · {branch} → {values.name.trim()}
                  </span>
                )}
              </p>

              {isLast ? (
                <VariablesStep rows={variables} onChange={setVariables} />
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Name" maxLength={100} required {...field('name')} />
                    <BranchField branches={branches.data} {...field('defaultBranch')} />
                  </div>
                  <DetectedSettings build={build}>
                    <Field
                      label="Install command"
                      placeholder={build.data?.installCommand ?? 'npm ci'}
                      maxLength={255}
                      {...field('installCommand')}
                    />
                    <Field
                      label="Build command"
                      placeholder={build.data?.buildCommand ?? 'npm run build'}
                      maxLength={255}
                      {...field('buildCommand')}
                    />
                    <Field
                      label="Output directory"
                      placeholder={build.data?.outputDirectory ?? 'Not used by a server'}
                      maxLength={255}
                      hint="Set it to serve only the files of this folder."
                      {...field('outputDirectory')}
                    />
                    <Field
                      label="Node version"
                      placeholder={build.data?.nodeVersion ?? '24'}
                      maxLength={20}
                      {...field('nodeVersion')}
                    />
                    <Field
                      label="Root directory"
                      placeholder="apps/web"
                      maxLength={255}
                      hint="Only when the site is in a subfolder of the repository."
                      {...field('rootDirectory')}
                      onBlur={() => setRoot(values.rootDirectory.trim())}
                    />
                  </DetectedSettings>
                </>
              )}

              {problem && (
                <p role="alert" className="text-sm text-destructive">
                  {problem}
                </p>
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
