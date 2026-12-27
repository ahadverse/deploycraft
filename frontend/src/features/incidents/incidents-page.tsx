'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Card, EmptyState, Select, Skeleton } from '@deploycraft/ui';
import { Siren } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Pager } from '@/components/pager';
import { StatusBadge } from '@/components/status-badge';
import { dateTime, statusLabel } from '@/lib/format';
import { listIncidents, listProjects, severities, statuses } from './api';
import { IncidentFormDialog } from './incident-form-dialog';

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
    if (projects.isError) {
        return <EmptyState tone="error" title="Could not load projects" description={projects.error.message} />;
    }
    if (projects.data.data.length === 0) {
        return <EmptyState title="No projects yet" description="Create a project first, then its incidents show here." />;
    }

    return (
        <div className="space-y-6">
            <PageHeader
                icon={Siren}
                title="Incidents"
                description="What went wrong, which deployment caused it, and what was done."
                actions={projectId > 0 && <IncidentFormDialog key={projectId} projectId={projectId} />}
            />

            <div className="flex flex-wrap gap-2">
                <Select aria-label="Project" value={projectId || ''}
                    onChange={(e) => {
                        setPage(1);
                        router.replace(`/incidents?project=${e.target.value}`);
                    }}>
                    <option value="" disabled>Select a project</option>
                    {projects.data.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                <Select aria-label="Status" value={status}
                    onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                    <option value="">All statuses</option>
                    {statuses.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                </Select>
                <Select aria-label="Severity" value={severity}
                    onChange={(e) => { setSeverity(e.target.value); setPage(1); }}>
                    <option value="">All severities</option>
                    {severities.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                </Select>
            </div>

            {projectId === 0 ? (
                <EmptyState title="Select a project" description="Its incidents show here." />
            ) : incidents.isPending ? (
                <Skeleton className="h-40 w-full" />
            ) : incidents.isError ? (
                <EmptyState tone="error" title="Could not load incidents" description={incidents.error.message} />
            ) : incidents.data.data.length === 0 ? (
                <EmptyState title="No incidents" description="Nothing matches these filters." />
            ) : (
                <Card className="gap-0 divide-y py-0">
                    {incidents.data.data.map((i) => (
                        <Link
                            key={i.id}
                            href={`/incidents/${i.id}`}
                            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-muted/50"
                        >
                            <StatusBadge status={i.severity} />
                            <span className="min-w-0 flex-1 basis-56">
                                <span className="block font-medium break-words">{i.title}</span>
                                <span className="text-xs text-muted-foreground">
                                    {i.environment.name} · {dateTime(i.startedAt)}
                                </span>
                            </span>
                            <StatusBadge status={i.status} />
                        </Link>
                    ))}
                </Card>
            )}

            {projectId > 0 && (
                <Pager page={page} hasNext={incidents.data?.data.length === 20} onPage={setPage} />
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
