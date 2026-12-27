import { Card } from '@deploycraft/ui';
import { ExternalLink, GitBranch } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { StatusBadge } from '@/components/status-badge';
import { dateTime } from '@/lib/format';
import type { ProjectCardData } from './api';
import { TechLogo, techOf } from './tech-logo';

/** The site's first screen; the logo of what it is built with for a backend or a new project. */
function Preview({ project }: { project: ProjectCardData }) {
  if (project.previewAt) {
    return (
      <Image
        src={`/api/v1/projects/${project.id}/preview?v=${Date.parse(project.previewAt)}`}
        alt=""
        fill
        unoptimized
        className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
      />
    );
  }
  const tech = techOf(project.framework);
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 bg-linear-to-br from-muted to-card">
      <TechLogo
        tech={tech}
        className="size-16 transition-transform duration-500 group-hover:scale-110"
      />
      <span className="text-sm font-medium text-muted-foreground">{project.framework ?? tech}</span>
    </div>
  );
}

export function ProjectCard({ project }: { project: ProjectCardData }) {
  const last = project.lastDeployment;
  const host = project.url.replace(/^https?:\/\//, '');
  return (
    <Card className="lift group relative gap-0 overflow-hidden py-0 hover:shadow-lg hover:ring-brand/40">
      <div className="relative aspect-16/10 overflow-hidden border-b bg-muted">
        <Preview project={project} />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate text-base font-semibold tracking-tight">
            {/* The whole card opens the project; the site's own link lies above this one. */}
            <Link href={`/projects/${project.id}`} className="after:absolute after:inset-0">
              {project.name}
            </Link>
          </h2>
          {project.status === 'SUSPENDED' ? (
            <StatusBadge status="SUSPENDED" />
          ) : last && last.status !== 'SUCCESS' ? (
            <StatusBadge status={last.status} />
          ) : project.live ? (
            <StatusBadge status="ACTIVE">Live</StatusBadge>
          ) : (
            <StatusBadge status="IDLE">Not deployed</StatusBadge>
          )}
        </div>
        {project.live ? (
          <a
            href={project.url}
            target="_blank"
            rel="noreferrer"
            title={host}
            className="relative z-10 flex w-fit max-w-full items-center gap-1.5 text-sm text-brand hover:underline"
          >
            <span className="truncate">{host}</span>
            <ExternalLink className="size-3.5 shrink-0" aria-hidden />
          </a>
        ) : (
          <p className="truncate text-sm text-muted-foreground" title={host}>
            {host}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-3 border-t pt-3 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5">
            <GitBranch className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {project.repoFullName} · {project.defaultBranch}
            </span>
          </span>
          {last && <span className="shrink-0">{dateTime(last.createdAt)}</span>}
        </div>
      </div>
    </Card>
  );
}
