'use client';

import { Input, Label, Select, Skeleton } from '@deploycraft/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Detail, Details } from '@/components/details';
import { MalwareNotice } from '@/components/malware-notice';
import type { DetectedBuild } from './api';
import { TechLogo, techOf } from './tech-logo';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  maxLength: number;
  hint?: string;
  placeholder?: string;
  required?: boolean;
}

export function Field({ label, value, onChange, hint, ...input }: FieldProps) {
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

interface BranchFieldProps {
  branches: string[] | undefined;
  value: string;
  onChange: (value: string) => void;
}

/** The repository's branches; a plain text field while they load or when GitHub cannot say. */
export function BranchField({ branches, value, onChange }: BranchFieldProps) {
  const id = useId();
  const hint = 'Every push to this branch deploys the site again.';
  if (!branches?.length) {
    return (
      <Field
        label="Branch to deploy"
        maxLength={100}
        required
        hint={hint}
        value={value}
        onChange={onChange}
      />
    );
  }
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Branch to deploy</Label>
      <Select
        id={id}
        aria-describedby={`${id}-hint`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {!branches.includes(value) && <option value={value}>{value}</option>}
        {branches.map((branch) => (
          <option key={branch} value={branch}>
            {branch}
          </option>
        ))}
      </Select>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}

/** What the branch is built with, found by reading it, and the settings to overrule that. */
export function DetectedSettings({
  build,
  children,
}: {
  build: UseQueryResult<DetectedBuild>;
  children: ReactNode;
}) {
  const found = build.data;
  return (
    <div className="space-y-4">
      {build.isPending ? (
        <div className="space-y-3 rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">Reading the repository…</p>
          <Skeleton className="h-10" />
        </div>
      ) : build.isError ? (
        <p role="alert" className="rounded-xl border p-4 text-sm text-muted-foreground">
          The framework could not be detected: {build.error.message}
        </p>
      ) : (
        found && (
          <>
            {found.malware.length > 0 && <MalwareNotice files={found.malware} />}
            <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                <TechLogo
                  tech={found.framework || found.installCommand ? techOf(found.framework) : 'HTML'}
                  className="size-5"
                />
                {found.framework ?? (found.installCommand ? 'Node project' : 'Plain HTML')}
                <span className="text-sm font-normal text-muted-foreground">
                  detected ·{' '}
                  {found.kind === 'server' ? 'runs as a server' : 'served as static files'}
                </span>
              </p>
              {found.installCommand && (
                <Details className="font-mono">
                  <Detail label="Install">{found.installCommand}</Detail>
                  <Detail label="Build">{found.buildCommand ?? '—'}</Detail>
                  {found.kind === 'server' ? (
                    <Detail label="Start">{found.startCommand}</Detail>
                  ) : (
                    <Detail label="Output directory">{found.outputDirectory}</Detail>
                  )}
                  <Detail label="Node">{found.nodeVersion}</Detail>
                </Details>
              )}
            </div>
          </>
        )
      )}
      <details className="group rounded-xl border">
        <summary className="flex list-none items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          Change build settings
          <span className="font-normal text-muted-foreground">(optional)</span>
        </summary>
        <div className="grid gap-4 border-t p-4 md:grid-cols-2">{children}</div>
      </details>
    </div>
  );
}
