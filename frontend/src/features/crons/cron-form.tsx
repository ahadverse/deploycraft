'use client';

import { useState } from 'react';
import { Button, Card, CardContent, Input, Label } from '@deploycraft/ui';
import type { CronJobItem } from './api';

type CronFormProps = {
  editing: CronJobItem | null;
  isSaving: boolean;
  onCreate: (data: { schedule: string; target: string }) => void;
  onUpdate: (cronId: number, schedule: string) => void;
  onCancelEdit: () => void;
};

export function CronForm({ editing, isSaving, onCreate, onUpdate, onCancelEdit }: CronFormProps) {
  const [schedule, setSchedule] = useState(editing?.schedule ?? '0 * * * *');
  const [target, setTarget] = useState(editing?.target ?? '');

  const submit = () => {
    if (editing) {
      onUpdate(editing.id, schedule);
    } else {
      onCreate({ schedule, target });
      setTarget('');
    }
  };

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="cron-schedule">Schedule</Label>
          <Input
            id="cron-schedule"
            value={schedule}
            onChange={(event) => setSchedule(event.target.value)}
            placeholder="0 * * * *"
            className="w-44"
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="cron-target">Target URL</Label>
          <Input
            id="cron-target"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            placeholder="https://example.com/hook"
            disabled={editing !== null}
            className="w-72"
          />
        </div>
        <Button onClick={submit} disabled={isSaving || !schedule || (!editing && !target)}>
          {editing ? 'Save schedule' : 'Add cron job'}
        </Button>
        {editing ? (
          <Button variant="outline" onClick={onCancelEdit}>
            Cancel
          </Button>
        ) : null}
        <p className="w-full text-xs text-muted-foreground">
          Five fields: minute hour day month weekday. Example: 0 9 * * MON runs Mondays at 9:00.
        </p>
      </CardContent>
    </Card>
  );
}
