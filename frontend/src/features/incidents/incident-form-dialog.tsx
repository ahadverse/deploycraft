'use client';

import { useState, type SyntheticEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import {
    Button, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Label, Select, Textarea,
} from '@deploycraft/ui';
import { statusLabel } from '@/lib/format';
import { listDeployments, listEnvironments, listReleases, severities } from './api';

function IncidentForm({ projectId, onDone }: { projectId: number; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [severity, setSeverity] = useState('SEV3');
    const [environmentId, setEnvironmentId] = useState('');
    const [deploymentId, setDeploymentId] = useState('');
    const [releaseId, setReleaseId] = useState('');

    const environments = useQuery({
        queryKey: ['incidents', 'environments', projectId],
        queryFn: () => listEnvironments(projectId),
    });
    const deployments = useQuery({
        queryKey: ['incidents', 'deployments', projectId],
        queryFn: () => listDeployments(projectId),
    });
    const releases = useQuery({
        queryKey: ['incidents', 'releases', projectId],
        queryFn: () => listReleases(projectId),
    });

    const create = useMutation({
        mutationFn: () =>
            apiFetch(`/projects/${projectId}/incidents`, {
                method: 'POST',
                body: JSON.stringify({
                    title: title.trim(),
                    description: description.trim() || null,
                    severity,
                    environmentId: Number(environmentId),
                    deploymentId: deploymentId ? Number(deploymentId) : undefined,
                    releaseId: releaseId ? Number(releaseId) : undefined,
                }),
            }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['incidents'] });
            onDone();
        },
    });

    const submit = (e: SyntheticEvent) => {
        e.preventDefault();
        create.mutate();
    };
    const error = create.error ?? environments.error ?? deployments.error ?? releases.error;

    return (
        <form onSubmit={submit} className="space-y-3">
            <Label htmlFor="title">Title</Label>
            <Input id="title" required maxLength={255} value={title}
                onChange={(e) => setTitle(e.target.value)} />
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" maxLength={10000} value={description}
                onChange={(e) => setDescription(e.target.value)} />

            <Select aria-label="Severity" className="w-full" value={severity}
                onChange={(e) => setSeverity(e.target.value)}>
                {severities.map((s) => <option key={s}>{s}</option>)}
            </Select>

            <Select aria-label="Environment" required className="w-full" value={environmentId}
                onChange={(e) => {
                    setEnvironmentId(e.target.value);
                    setDeploymentId('');
                }}>
                <option value="">Select environment</option>
                {environments.data?.map((env) => <option key={env.id} value={env.id}>{env.name}</option>)}
            </Select>

            <Select aria-label="Deployment" className="w-full" value={deploymentId}
                onChange={(e) => setDeploymentId(e.target.value)}>
                <option value="">Live deployment (default)</option>
                {deployments.data?.data
                    .filter((d) => d.environmentId === Number(environmentId))
                    .map((d) => (
                        <option key={d.id} value={d.id}>
                            #{d.id} · {d.commitSha.slice(0, 7)} · {statusLabel(d.status)}
                        </option>
                    ))}
            </Select>

            <Select aria-label="Release" className="w-full" value={releaseId}
                onChange={(e) => setReleaseId(e.target.value)}>
                <option value="">Release from deployment (optional)</option>
                {releases.data?.data.map((r) => <option key={r.id} value={r.id}>{r.version}</option>)}
            </Select>

            {error && <p className="text-destructive text-sm">{error.message}</p>}
            <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Saving…' : 'Create'}
            </Button>
        </form>
    );
}

export function IncidentFormDialog({ projectId }: { projectId: number }) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Button size="sm" onClick={() => setOpen(true)}>New incident</Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>New incident</DialogTitle></DialogHeader>
                    <IncidentForm projectId={projectId} onDone={() => setOpen(false)} />
                </DialogContent>
            </Dialog>
        </>
    );
}
