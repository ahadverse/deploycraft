'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
    Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton,
} from '@deploycraft/ui';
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
    if (projects.isError) return <p>{projects.error.message}</p>;
    if (projects.data.data.length === 0) return <p>No projects yet.</p>;

    const projectName = projects.data.data.find((p) => p.id === projectId)?.name;

    return (
        <div className="mx-auto w-full max-w-7xl space-y-6">
            <div>
                <h1 className="text-2xl font-semibold">Releases</h1>
                <p className="text-muted-foreground text-sm">Versioned releases across your projects.</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                    aria-label="Project"
                    className="bg-background rounded-md border p-2 text-sm"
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
                </select>
                {projectId > 0 && <ReleaseFormDialog key={projectId} projectId={projectId} />}
            </div>

            {projectId === 0 ? (
                <p>Select a project to see its releases.</p>
            ) : releases.isPending ? (
                <Skeleton className="h-40 w-full" />
            ) : releases.isError ? (
                <p>{releases.error.message}</p>
            ) : releases.data.data.length === 0 ? (
                <p>No releases yet.</p>
            ) : (
                <>
                    <div className="grid gap-4 lg:grid-cols-2">
                        {releases.data.data.map((r) => (
                            <Card key={r.id} className="hover:bg-muted/40">
                                <Link href={`/releases/${r.id}`} className="block">
                                    <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
                                        <div className="space-y-1">
                                            <CardTitle className="font-mono">{r.version}</CardTitle>
                                            <CardDescription>
                                                {r.title ?? projectName} ·{' '}
                                                {r.publishedAt
                                                    ? new Date(r.publishedAt).toLocaleDateString()
                                                    : 'Not published'}
                                            </CardDescription>
                                        </div>
                                        <Badge>{r.status}</Badge>
                                    </CardHeader>
                                </Link>
                                <CardContent className="flex items-center justify-between border-t pt-4 text-sm">
                                    <Link href={`/releases/${r.id}`} className="text-muted-foreground flex-1">
                                        {r._count.deployments} linked deployments · View details →
                                    </Link>
                                    <ReleaseFormDialog projectId={projectId} release={r} />
                                </CardContent>
                            </Card>
                        ))}
                    </div>

                    <div className="flex gap-2">
                        <Button size="sm" variant="outline" disabled={page === 1}
                            onClick={() => setPage(page - 1)}>
                            Previous
                        </Button>
                        <Button size="sm" variant="outline" disabled={releases.data.data.length < 20}
                            onClick={() => setPage(page + 1)}>
                            Next
                        </Button>
                    </div>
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