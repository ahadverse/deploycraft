'use client';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Select,
  Skeleton,
} from '@deploycraft/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import {
  CHANNELS,
  EVENTS,
  createChannel,
  deleteChannel,
  listChannels,
  testChannel,
  updateChannel,
  type ChannelRow,
  type ChannelType,
  type NotificationEvent,
} from './api';

const ALL_EVENTS = Object.keys(EVENTS) as NotificationEvent[];

function EventPicker({
  value,
  onChange,
}: {
  value: NotificationEvent[];
  onChange: (events: NotificationEvent[]) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Send me</legend>
      {ALL_EVENTS.map((event) => (
        <label key={event} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.includes(event)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, event] : value.filter((v) => v !== event))
            }
          />
          {EVENTS[event]}
        </label>
      ))}
    </fieldset>
  );
}

/** M8.5: where deploy, incident and cron alerts are sent. */
export function NotificationsPage() {
  const queryClient = useQueryClient();
  const key = ['notification-channels'];
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const channels = useQuery({ queryKey: key, queryFn: listChannels });

  // Add
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<ChannelType>('SLACK');
  const [target, setTarget] = useState('');
  const [events, setEvents] = useState<NotificationEvent[]>(ALL_EVENTS);
  // Edit / delete
  const [editing, setEditing] = useState<ChannelRow>();
  const [editTarget, setEditTarget] = useState('');
  const [editEvents, setEditEvents] = useState<NotificationEvent[]>([]);
  const [removing, setRemoving] = useState<ChannelRow>();

  const add = useMutation({
    mutationFn: () => createChannel({ channel: type, target: target.trim(), events }),
    onSuccess: () => {
      setAdding(false);
      setTarget('');
      setEvents(ALL_EVENTS);
      toast.success('Channel added');
      void refresh();
    },
  });
  const edit = useMutation({
    mutationFn: () => updateChannel(editing!.id, { target: editTarget.trim(), events: editEvents }),
    onSuccess: () => {
      setEditing(undefined);
      toast.success('Channel saved');
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteChannel(id),
    onSuccess: () => {
      setRemoving(undefined);
      void refresh();
    },
  });
  const test = useMutation({
    mutationFn: (id: number) => testChannel(id),
    onSuccess: () => toast.success('Test message sent'),
    onError: (error) => toast.error(error.message),
  });

  const openEdit = (row: ChannelRow) => {
    edit.reset();
    setEditing(row);
    setEditTarget(row.target);
    setEditEvents(row.events);
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <PageHeader
        icon={Bell}
        title="Notifications"
        description="Get told when a deployment fails, an incident opens or a cron job fails."
        actions={
          <Button
            onClick={() => {
              add.reset();
              setAdding(true);
            }}
          >
            <Plus />
            Add channel
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Channels</CardTitle>
          <CardDescription>Each channel gets only the events you pick for it</CardDescription>
        </CardHeader>
        <CardContent>
          {channels.isPending ? (
            <Skeleton className="h-24" />
          ) : channels.isError ? (
            <p className="text-sm text-destructive">{channels.error.message}</p>
          ) : channels.data.length === 0 ? (
            <EmptyState
              title="No channels yet"
              description="Add Slack, Discord, a webhook or an email address."
            />
          ) : (
            <div className="divide-y">
              {channels.data.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{CHANNELS[row.channel].label}</Badge>
                      <span className="truncate font-mono text-xs">{row.target}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {row.events.map((event) => (
                        <Badge key={event} variant="outline">
                          {EVENTS[event]}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={test.isPending && test.variables === row.id}
                      onClick={() => test.mutate(row.id)}
                    >
                      {test.isPending && test.variables === row.id ? 'Sending…' : 'Send test'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(row)}>
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add channel</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (target.trim() && events.length > 0) add.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="channel-type">Channel</Label>
              <Select
                id="channel-type"
                className="w-full"
                value={type}
                onChange={(e) => setType(e.target.value as ChannelType)}
              >
                {(Object.keys(CHANNELS) as ChannelType[]).map((c) => (
                  <option key={c} value={c}>
                    {CHANNELS[c].label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="channel-target">{type === 'EMAIL' ? 'Email address' : 'URL'}</Label>
              <Input
                id="channel-target"
                placeholder={CHANNELS[type].placeholder}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{CHANNELS[type].hint}</p>
            </div>
            <EventPicker value={events} onChange={setEvents} />
            {add.isError && <p className="text-sm text-destructive">{add.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!target.trim() || events.length === 0 || add.isPending}
              >
                {add.isPending ? 'Adding…' : 'Add'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing ? CHANNELS[editing.channel].label : ''} channel</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (editTarget.trim() && editEvents.length > 0) edit.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="edit-target">
                {editing?.channel === 'EMAIL' ? 'Email address' : 'URL'}
              </Label>
              <Input
                id="edit-target"
                value={editTarget}
                onChange={(e) => setEditTarget(e.target.value)}
              />
            </div>
            <EventPicker value={editEvents} onChange={setEditEvents} />
            {edit.isError && <p className="text-sm text-destructive">{edit.error.message}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(undefined)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!editTarget.trim() || editEvents.length === 0 || edit.isPending}
              >
                {edit.isPending ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(undefined)}
        title="Delete this channel?"
        description={
          removing ? `${CHANNELS[removing.channel].label}: ${removing.target}` : undefined
        }
        confirmLabel="Delete"
        destructive
        pending={remove.isPending}
        error={remove.isError ? remove.error.message : undefined}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}
