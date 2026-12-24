'use client';

import { useState, type SyntheticEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import type { Release } from '@deploycraft/shared';
import {
    Button, Dialog, DialogContent, DialogHeader, DialogTitle,
    Input, Label, Textarea,
} from '@deploycraft/ui';

type Props = { projectId: number; release?: Release };

function ReleaseForm({ projectId, release, onDone }: Props & { onDone: () => void }) {
    const queryClient = useQueryClient();
    const [version, setVersion] = useState(release?.version ?? '');
    const [title, setTitle] = useState(release?.title ?? '');
    const [tag, setTag] = useState(release?.tag ?? '');
    const [notes, setNotes] = useState(release?.notes ?? '');

    const save = useMutation({
        mutationFn: () => {
            const fields = {
                title: title.trim() || null,
                tag: tag.trim() || null,
                notes: notes.trim() || null,
            };
            return release
                ? apiFetch<Release>(`/releases/${release.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify(fields),
                })
                : apiFetch<Release>(`/projects/${projectId}/releases`, {
                    method: 'POST',
                    body: JSON.stringify({ ...fields, version: version.trim() }),
                });
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: ['releases'] });
            onDone();
        },
    });

    function submit(e: SyntheticEvent) {
        e.preventDefault();
        save.mutate();
    }

    return (
        <form onSubmit={submit} className="space-y-3">
            <Label htmlFor="version">Version</Label>
            <Input id="version" required maxLength={50} disabled={!!release}
                value={version} onChange={(e) => setVersion(e.target.value)} />
            <Label htmlFor="title">Title</Label>
            <Input id="title" maxLength={200} value={title}
                onChange={(e) => setTitle(e.target.value)} />
            <Label htmlFor="tag">Tag</Label>
            <Input id="tag" maxLength={100} value={tag}
                onChange={(e) => setTag(e.target.value)} />
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" maxLength={10000} value={notes}
                onChange={(e) => setNotes(e.target.value)} />
            {save.isError && <p className="text-destructive text-sm">{save.error.message}</p>}
            <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Saving...' : 'Save'}
            </Button>
        </form>
    );
}

export function ReleaseFormDialog({ projectId, release }: Props) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Button size="sm" variant={release ? 'outline' : 'default'} onClick={() => setOpen(true)}>
                {release ? 'Edit' : 'New release'}
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{release ? 'Edit release' : 'New release'}</DialogTitle>
                    </DialogHeader>
                    <ReleaseForm projectId={projectId} release={release} onDone={() => setOpen(false)} />
                </DialogContent>
            </Dialog>
        </>
    );
}