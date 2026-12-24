'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@deploycraft/api-client';
import { Button, Card, CardContent, CardHeader, CardTitle, Textarea } from '@deploycraft/ui';

type Event = {
    id: number; type: string; message: string; createdAt: string;
    createdBy: { name: string | null };
};

const icons: Record<string, string> = { CREATED: '🆕', STATUS_CHANGE: '🔄', COMMENT: '💬' };

export function IncidentTimeline({ incidentId }: { incidentId: number }) {
    const queryClient = useQueryClient();
    const [message, setMessage] = useState('');
    const key = ['incidents', 'events', incidentId];

    const events = useQuery({
        queryKey: key,
        queryFn: () => apiFetch<Event[]>(`/incidents/${incidentId}/events`),
    });
    const add = useMutation({
        mutationFn: () =>
            apiFetch(`/incidents/${incidentId}/events`, {
                method: 'POST',
                body: JSON.stringify({ message: message.trim() }),
            }),
        onSuccess: () => {
            setMessage('');
            return queryClient.invalidateQueries({ queryKey: key });
        },
    });

    return (
        <Card>
            <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
                {events.isPending && <p>Loading...</p>}
                {events.isError && <p className="text-destructive">{events.error.message}</p>}
                {events.data?.length === 0 && <p>No events yet.</p>}
                {events.data?.map((e) => (
                    <div key={e.id} className="flex gap-3 border-b pb-2">
                        <span>{icons[e.type] ?? '•'}</span>
                        <div>
                            <p className="whitespace-pre-wrap">{e.message}</p>
                            <p className="text-muted-foreground">
                                {e.createdBy.name ?? 'Unknown'} · {new Date(e.createdAt).toLocaleString()}
                            </p>
                        </div>
                    </div>
                ))}
                <Textarea aria-label="Comment" maxLength={10000} value={message}
                    onChange={(e) => setMessage(e.target.value)} />
                {add.isError && <p className="text-destructive">{add.error.message}</p>}
                <Button size="sm" disabled={!message.trim() || add.isPending} onClick={() => add.mutate()}>
                    Add comment
                </Button>
            </CardContent>
        </Card>
    );
}