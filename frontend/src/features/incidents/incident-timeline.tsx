'use client';

import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton, Textarea } from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, Link2, MessageSquare, Pencil, PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { addIncidentComment, listIncidentEvents } from './api';

const ICONS: Record<string, typeof MessageSquare> = {
    CREATED: PlusCircle,
    STATUS_CHANGE: ArrowRightLeft,
    COMMENT: MessageSquare,
    UPDATE: Pencil,
    DEPLOYMENT_LINKED: Link2,
    RESOLVED: CheckCircle2,
};

/** T33: every event of the incident, oldest first, and a comment box. */
export function IncidentTimeline({ incidentId }: { incidentId: number }) {
    const queryClient = useQueryClient();
    const [message, setMessage] = useState('');
    const key = ['incidents', 'events', incidentId];

    const events = useQuery({ queryKey: key, queryFn: () => listIncidentEvents(incidentId) });
    const comment = useMutation({
        mutationFn: () => addIncidentComment(incidentId, message.trim()),
        onSuccess: () => {
            setMessage('');
            void queryClient.invalidateQueries({ queryKey: key });
        },
    });

    return (
        <Card>
            <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
            <CardContent className="space-y-4">
                {events.isPending ? (
                    <Skeleton className="h-24 w-full" />
                ) : events.isError ? (
                    <p className="text-destructive text-sm">{events.error.message}</p>
                ) : events.data.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No events yet.</p>
                ) : (
                    <ol className="space-y-3 border-l pl-4">
                        {events.data.map((e) => {
                            const Icon = ICONS[e.type] ?? MessageSquare;
                            return (
                                <li key={e.id} className="relative">
                                    <span className="bg-background absolute top-0.5 -left-[1.6rem] rounded-full p-0.5">
                                        <Icon className="text-muted-foreground size-4" />
                                    </span>
                                    <p className="text-sm whitespace-pre-wrap">{e.message}</p>
                                    <p className="text-muted-foreground text-xs">
                                        {e.type.replace('_', ' ').toLowerCase()} · {e.createdBy.name ?? 'Unknown'} ·{' '}
                                        {new Date(e.createdAt).toLocaleString()}
                                    </p>
                                </li>
                            );
                        })}
                    </ol>
                )}

                <form
                    className="space-y-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (message.trim()) comment.mutate();
                    }}
                >
                    <Textarea
                        placeholder="Add a comment"
                        value={message}
                        maxLength={10_000}
                        onChange={(e) => setMessage(e.target.value)}
                    />
                    {comment.isError && <p className="text-destructive text-sm">{comment.error.message}</p>}
                    <Button type="submit" size="sm" disabled={!message.trim() || comment.isPending}>
                        {comment.isPending ? 'Posting…' : 'Comment'}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}
