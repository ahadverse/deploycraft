'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Card, CardContent, Skeleton } from '@deploycraft/ui';
import { listIncidents, listProjects, severities, statuses } from './api';
import { IncidentFormDialog } from './incident-form-dialog';

const box = 'bg-background rounded-md border p-2 text-sm';

function IncidentsContent() {
    const router = useRouter();
    const projectId = Number(useSearchParams().get('project')) || 0;
    const [status, setStatus] = useState('');
    const [severity, setSeverity] = useState('');
    const [page, setPage] = useState(1);

    const query = new URLSearchParams({ page: String(page), limit: '20' });
    if (status) query.set('status', status);
    if (severity) query.set('severity', severity);

    const projects = useQuery({ queryKey: ['incidents', 'projects'], queryFn: listProjects });
    const incidents = useQuery({
        queryKey: ['incidents', 'list', projectId, query.toString()],
        queryFn: () => listIncidents(projectId, query.toString()),
        enabled: projectId > 0,
    });

    if (projects.isPending) return <Skeleton className="h-40 w-full" />;
    if (projects.isError) return <p>{projects.error.message}</p>;
    if (projects.data.data.length === 0) return <p>No projects yet.</p>;

    return (
        <div className="mx-auto w-full max-w-7xl space-y-4">
            <h1 className="text-2xl font-semibold">Incidents</h1>

            <div className="flex flex-wrap gap-2">
                <select aria-label="Project" className={box} value={projectId || ''}
                    onChange={(e) => {
                        setPage(1);
                        router.replace(`/incidents?project=${e.target.value}`);
                    }}>
                    <option value="" disabled>Select a project</option>
                    {projects.data.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <select aria-label="Status" className={box} value={status}
                    onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                    <option value="">All statuses</option>
                    {statuses.map((s) => <option key={s}>{s}</option>)}
                </select>
                <select aria-label="Severity" className={box} value={severity}
                    onChange={(e) => { setSeverity(e.target.value); setPage(1); }}>
                    <option value="">All severities</option>
                    {severities.map((s) => <option key={s}>{s}</option>)}
                </select>
                {projectId > 0 && <IncidentFormDialog key={projectId} projectId={projectId} />}
            </div>

            {projectId === 0 ? (
                <p>Select a project to see its incidents.</p>
            ) : incidents.isPending ? (
                <Skeleton className="h-40 w-full" />
            ) : incidents.isError ? (
                <p>{incidents.error.message}</p>
            ) : incidents.data.data.length === 0 ? (
                <p>No incidents found.</p>
            ) : (
                incidents.data.data.map((i) => (
                    <Link key={i.id} href={`/incidents/${i.id}`} className="block">
                        <Card>
                            <CardContent className="flex flex-wrap items-center gap-3 pt-4 text-sm">
                                <Badge variant="secondary">{i.severity}</Badge>
                                <span className="flex-1 font-medium">{i.title}</span>
                                <span>{i.environment.name}</span>
                                <span>{new Date(i.startedAt).toLocaleString()}</span>
                                <Badge>{i.status}</Badge>
                            </CardContent>
                        </Card>
                    </Link>
                ))
            )}

            {projectId > 0 && (
                <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={page === 1}
                        onClick={() => setPage(page - 1)}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={(incidents.data?.data.length ?? 0) < 20}
                        onClick={() => setPage(page + 1)}>Next</Button>
                </div>
            )}
        </div>
    );
}

export function IncidentsPage() {
    return (
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <IncidentsContent />
        </Suspense>
    );
}