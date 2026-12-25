'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiFetchPage } from '@deploycraft/api-client';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@deploycraft/ui';
import type { DeploymentItem, ReleaseDetail } from './api';
import { ReleaseFormDialog } from './release-form-dialog';
import { ReleaseChecklist } from './release-checklist';

function DetailContent() {
    const id = Number(useParams<{ id: string }>().id);
    const queryClient = useQueryClient();
    const [selected, setSelected] = useState('');

    const release = useQuery({
        queryKey: ['releases', 'detail', id],
        queryFn: () => apiFetch<ReleaseDetail>(`/releases/${id}`),
    });
    const projectId = release.data?.projectId;
    const options = useQuery({
        queryKey: ['releases', 'deployments', projectId],
        queryFn: () => apiFetchPage<DeploymentItem>(`/projects/${projectId}/deployments?limit=100`),
        enabled: !!projectId,
    });

    const refresh = () => queryClient.invalidateQueries({ queryKey: ['releases'] });

    const publish = useMutation({
        mutationFn: () => apiFetch(`/releases/${id}/publish`, { method: 'POST' }),
        onSuccess: refresh,
    });
    const link = useMutation({
        mutationFn: (deploymentId: number) =>
            apiFetch(`/releases/${id}/deployments`, {
                method: 'POST',
                body: JSON.stringify({ deploymentId }),
            }),
        onSuccess: () => {
            setSelected('');
            return refresh();
        },
    });
    const unlink = useMutation({
        mutationFn: (deploymentId: number) =>
            apiFetch(`/releases/${id}/deployments/${deploymentId}`, { method: 'DELETE' }),
        onSuccess: refresh,
    });

    if (release.isPending) return <Skeleton className="h-40 w-full" />;
    if (release.isError) return <p>{release.error.message}</p>;

    const r = release.data;
    const available = (options.data?.data ?? []).filter(
        (o) => !r.deployments.some((d) => d.id === o.id),
    );
    const error = publish.error ?? link.error ?? unlink.error ?? options.error;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-6">
            <Link href={`/releases?project=${r.projectId}`} className="text-muted-foreground text-sm">
                ← Releases
            </Link>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <h1 className="font-mono text-2xl font-semibold">{r.version}</h1>
                    <Badge>{r.status}</Badge>
                </div>
                <div className="flex gap-2">
                    <Button size="sm" variant="outline" render={<Link href={`/releases/${r.id}/trace`} />}>
                        Trace
                    </Button>
                    <ReleaseFormDialog projectId={r.projectId} release={r} />
                    {r.status !== 'RELEASED' && (
                        <Button size="sm" disabled={publish.isPending}
                            onClick={() => window.confirm('Publish this release?') && publish.mutate()}>
                            Publish
                        </Button>
                    )}
                </div>
            </div>

            {error && <p className="text-destructive text-sm">{error.message}</p>}

            <Card>
                <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                    <p>Title: {r.title ?? '-'}</p>
                    <p>Tag: {r.tag ?? '-'}</p>
                    <p>Notes: {r.notes ?? '-'}</p>
                    <p>Changelog: {r.changelog ?? '-'}</p>
                    <p>Published: {r.publishedAt ? new Date(r.publishedAt).toLocaleString() : '-'}</p>
                    <p>Created: {new Date(r.createdAt).toLocaleString()}</p>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Linked deployments</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <div className="flex gap-2">
                        <select aria-label="Deployment" value={selected}
                            onChange={(e) => setSelected(e.target.value)}
                            className="bg-background min-w-0 flex-1 rounded-md border p-2">
                            <option value="">Select a deployment</option>
                            {available.map((o) => (
                                <option key={o.id} value={o.id}>
                                    #{o.id} · {o.commitSha.slice(0, 7)} · {o.status}
                                </option>
                            ))}
                        </select>
                        <Button size="sm" disabled={!selected || link.isPending}
                            onClick={() => link.mutate(Number(selected))}>
                            Link
                        </Button>
                    </div>

                    {r.deployments.length === 0 && <p>No deployments linked.</p>}
                    {r.deployments.map((d) => (
                        <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-2">
                            <span className="font-mono">{d.commitSha.slice(0, 7)}</span>
                            <span>{d.environment.name}</span>
                            <Badge variant="secondary">{d.status}</Badge>
                            <Button size="sm" variant="outline" disabled={unlink.isPending}
                                onClick={() => unlink.mutate(d.id)}>
                                Unlink
                            </Button>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <ReleaseChecklist key={r.id} releaseId={r.id} changelog={r.changelog} />
        </div>
    );
}

export function ReleaseDetailPage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <DetailContent />
        </Suspense>
    );
}