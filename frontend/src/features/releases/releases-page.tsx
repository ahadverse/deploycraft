'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
    Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Select, Skeleton,
} from '@deploycraft/ui';
import { ArrowRight, Tags } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Pager } from '@/components/pager';
import { StatusBadge } from '@/components/status-badge';
import { dateOnly } from '@/lib/format';
import { listProjects, listReleases } from './api';
import { ReleaseFormDialog } from './release-form-dialog';

function ReleasesContent() {
    const router = useRouter();
    const projectId = Number(useSearchParams().get('project')) || 0;
    const [page, setPage] = useState(1);

    const projects = useQuery({ queryKey: ['releases', 'projects'], queryFn: listProjects });
    const releases = useQuery({
        queryKey: ['releases', 'list', projectId, page],
        queryFn: () => listReleases(projectId, page),
        enabled: projectId > 0,
    });

    if (projects.isPending) return <Skeleton className="h-40 w-full" />;
    if (projects.isError) {
        return <EmptyState tone="error" title="Could not load projects" description={projects.error.message} />;
    }
    if (projects.data.data.length === 0) {
        return <EmptyState title="No projects yet" description="Create a project first, then its releases show here." />;
    }

    const projectName = projects.data.data.find((p) => p.id === projectId)?.name;

    return (
        <div className="space-y-6">
            <PageHeader
                icon={Tags}
                title="Releases"
                description="Versioned releases, with the deployments that belong to them."
                actions={projectId > 0 && <ReleaseFormDialog key={projectId} projectId={projectId} />}
            />

            <Select
                aria-label="Project"
                value={projectId || ''}
                onChange={(e) => {
                    setPage(1);
                    router.replace(`/releases?project=${e.target.value}`);
                }}
            >
                <option value="" disabled>Select a project</option>
                {projects.data.data.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                ))}
            </Select>

            {projectId === 0 ? (
                <EmptyState title="Select a project" description="Its releases show here." />
            ) : releases.isPending ? (
                <Skeleton className="h-40 w-full" />
            ) : releases.isError ? (
                <EmptyState tone="error" title="Could not load releases" description={releases.error.message} />
            ) : releases.data.data.length === 0 ? (
                <EmptyState title="No releases yet" description="Create the first one to group deployments under a version." />
            ) : (
                <>
                    <div className="grid gap-4 lg:grid-cols-2">
                        {releases.data.data.map((r) => (
                            <Card key={r.id} className="pb-0 transition-shadow hover:shadow-md">
                                <Link href={`/releases/${r.id}`} className="block">
                                    <CardHeader className="flex items-start justify-between gap-4">
                                        <div className="min-w-0 space-y-1">
                                            <CardTitle className="font-mono">{r.version}</CardTitle>
                                            <CardDescription className="break-words">
                                                {r.title ?? projectName} ·{' '}
                                                {r.publishedAt ? dateOnly(r.publishedAt) : 'Not published'}
                                            </CardDescription>
                                        </div>
                                        <StatusBadge status={r.status} />
                                    </CardHeader>
                                </Link>
                                <CardContent className="flex items-center justify-between gap-3 border-t bg-muted/40 py-3">
                                    <Link
                                        href={`/releases/${r.id}`}
                                        className="flex flex-1 items-center gap-1.5 text-muted-foreground hover:text-foreground"
                                    >
                                        {r._count.deployments} linked deployment{r._count.deployments === 1 ? '' : 's'}
                                        <ArrowRight className="size-4" aria-hidden />
                                    </Link>
                                    <ReleaseFormDialog projectId={projectId} release={r} />
                                </CardContent>
                            </Card>
                        ))}
                    </div>

                    <Pager page={page} hasNext={releases.data.data.length === 20} onPage={setPage} />
                </>
            )}
        </div>
    );
}

export function ReleasesPage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <ReleasesContent />
        </Suspense>
    );
}
