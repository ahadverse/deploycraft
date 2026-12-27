'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea } from '@deploycraft/ui';

type Item = { id: number; title: string; checked: boolean; position: number };

const send = (path: string, method: string, body?: object) =>
    apiFetch(path, { method, body: body ? JSON.stringify(body) : undefined });

export function ReleaseChecklist({ releaseId, changelog }: { releaseId: number; changelog: string | null }) {
    const queryClient = useQueryClient();
    const [title, setTitle] = useState('');
    const [log, setLog] = useState(changelog ?? '');

    const list = useQuery({
        queryKey: ['releases', 'checklist', releaseId],
        queryFn: () => apiFetch<Item[]>(`/releases/${releaseId}/checklist`),
    });
    const action = useMutation({
        mutationFn: (run: () => Promise<unknown>) => run(),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['releases'] }),
    });

    const items = list.data ?? [];

    const move = (index: number, step: number) => {
        const a = items[index];
        const b = items[index + step];
        if (!a || !b) return;
        action.mutate(async () => {
            await send(`/checklist-items/${a.id}`, 'PATCH', { position: b.position });
            await send(`/checklist-items/${b.id}`, 'PATCH', { position: a.position });
        });
    };

    const rename = (item: Item) => {
        const next = window.prompt('Rename item', item.title)?.trim();
        if (next) action.mutate(() => send(`/checklist-items/${item.id}`, 'PATCH', { title: next }));
    };

    const add = () => {
        const value = title.trim();
        if (!value) return;
        action.mutate(async () => {
            await send(`/releases/${releaseId}/checklist`, 'POST', { title: value });
            setTitle('');
        });
    };

    return (
        <>
            {action.isError && <p className="text-destructive text-sm">{action.error.message}</p>}
            <Card>
                <CardHeader>
                    <CardTitle>Checklist</CardTitle>
                    <CardDescription>
                        {items.filter((i) => i.checked).length} of {items.length} done
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <div className="flex gap-2">
                        <Input aria-label="New item" placeholder="Add something to check before release" maxLength={255} value={title}
                            onChange={(e) => setTitle(e.target.value)} />
                        <Button disabled={action.isPending} onClick={add}>Add</Button>
                    </div>
                    {list.isPending && <p>Loading...</p>}
                    {list.isError && <p className="text-destructive">{list.error.message}</p>}
                    {list.isSuccess && items.length === 0 && <p className="text-muted-foreground">No items yet.</p>}
                    {items.map((item, index) => (
                        <div key={item.id} className="flex flex-wrap items-center gap-2 border-t pt-3">
                            {/* The title keeps the first line on a phone; the buttons go under it. */}
                            <label className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1">
                                <input type="checkbox" checked={item.checked}
                                    disabled={action.isPending}
                                    onChange={(e) => {
                                        const checked = e.target.checked;
                                        action.mutate(() => send(`/checklist-items/${item.id}`, 'PATCH', { checked }));
                                    }} />
                                <span className="min-w-0 break-words">{item.title}</span>
                            </label>
                            <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={action.isPending || index === 0}
                                onClick={() => move(index, -1)}><ArrowUp /></Button>
                            <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={action.isPending || index === items.length - 1}
                                onClick={() => move(index, 1)}><ArrowDown /></Button>
                            <Button size="sm" variant="outline" onClick={() => rename(item)}>Rename</Button>
                            <Button size="sm" variant="outline" disabled={action.isPending}
                                onClick={() => action.mutate(() => send(`/checklist-items/${item.id}`, 'DELETE'))}>
                                Delete
                            </Button>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Changelog</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                    <Textarea aria-label="Changelog" maxLength={10000} value={log}
                        onChange={(e) => setLog(e.target.value)} />
                    <Button size="sm" disabled={action.isPending}
                        onClick={() => action.mutate(() =>
                            send(`/releases/${releaseId}`, 'PATCH', { changelog: log.trim() || null }))}>
                        Save changelog
                    </Button>
                </CardContent>
            </Card>
        </>
    );
}
