'use client';

import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton, Textarea } from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, Link2, MessageSquare, Pencil, PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { dateTime } from '@/lib/format';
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
                    <ol className="ml-3 space-y-5 border-l pl-6">
                        {events.data.map((e) => {
                            const Icon = ICONS[e.type] ?? MessageSquare;
                            return (
                                <li key={e.id} className="relative">
                                    <span className="absolute top-0 -left-[2.3rem] grid size-6 place-items-center rounded-full bg-muted ring-4 ring-card">
                                        <Icon className="text-muted-foreground size-3.5" />
                                    </span>
                                    <p className="text-sm whitespace-pre-wrap">{e.message}</p>
                                    <p className="text-muted-foreground mt-0.5 text-xs">
                                        {e.type.replace('_', ' ').toLowerCase()} · {e.createdBy.name ?? 'Unknown'} ·{' '}
                                        {dateTime(e.createdAt)}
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
