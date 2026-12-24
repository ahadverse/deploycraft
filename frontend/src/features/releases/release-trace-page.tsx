'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { Badge, Card, CardContent, CardHeader, CardTitle, Skeleton } from '@deploycraft/ui';

type Trace = {
    id: number; version: string; status: string; publishedAt: string | null; createdAt: string;
    deployments: {
        id: number; commitSha: string; status: string; createdAt: string;
        environment: { name: string };
        incidents: {
            id: number; title: string; severity: string; status: string; startedAt: string;
        }[];
    }[];
};

const time = (value: string) => new Date(value).toLocaleString();

function TraceContent() {
    const id = Number(useParams<{ id: string }>().id);
    const trace = useQuery({
        queryKey: ['releases', 'trace', id],
        queryFn: () => apiFetch<Trace>(`/releases/${id}/trace`),
    });

    if (trace.isPending) return <Skeleton className="h-40 w-full" />;
    if (trace.isError) return <p>{trace.error.message}</p>;
    const r = trace.data;

    return (
        <div className="mx-auto w-full max-w-5xl space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <Link href={`/releases/${r.id}`} className="font-mono text-2xl font-semibold underline">
                    {r.version}
                </Link>
                <Badge>{r.status}</Badge>
                <span className="text-muted-foreground text-sm">
                    {r.publishedAt ? `Published ${time(r.publishedAt)}` : `Created ${time(r.createdAt)}`}
                </span>
            </div>

            {r.deployments.length === 0 && <p>No deployments linked.</p>}
            {r.deployments.map((d) => (
                <Card key={d.id}>
                    <CardHeader>
                        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                            <Link href={`/deployments/${d.id}`} className="font-mono underline">
                                {d.commitSha.slice(0, 7)}
                            </Link>
                            <span>{d.environment.name}</span>
                            <Badge variant="secondary">{d.status}</Badge>
                            <span className="text-muted-foreground text-sm">{time(d.createdAt)}</span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 border-l pl-6 text-sm">
                        {d.incidents.length === 0 && <p>No incidents.</p>}
                        {d.incidents.map((i) => (
                            <div key={i.id} className="flex flex-wrap items-center gap-2">
                                <Badge variant="secondary">{i.severity}</Badge>
                                <Link href={`/incidents/${i.id}`} className="underline">{i.title}</Link>
                                <Badge>{i.status}</Badge>
                                <span className="text-muted-foreground">{time(i.startedAt)}</span>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}

export function ReleaseTracePage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <TraceContent />
        </Suspense>
    );
}