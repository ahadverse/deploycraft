'use client';

import { useEffect, useState } from 'react';
import { Button, Input, Label } from '@deploycraft/ui';
import type { CronJobItem } from './api';

type CronFormProps = {
  editing: CronJobItem | null;
  isSaving: boolean;
  onCreate: (data: { schedule: string; target: string }) => void;
  onUpdate: (cronId: number, schedule: string) => void;
  onCancelEdit: () => void;
};

export function CronForm({ editing, isSaving, onCreate, onUpdate, onCancelEdit }: CronFormProps) {
  const [schedule, setSchedule] = useState('0 * * * *');
  const [target, setTarget] = useState('');

  useEffect(() => {
    if (editing) {
      setSchedule(editing.schedule);
      setTarget(editing.target);
    }
  }, [editing]);

  const submit = () => {
    if (editing) {
      onUpdate(editing.id, schedule);
    } else {
      onCreate({ schedule, target });
      setTarget('');
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-md border p-4">
      <div className="space-y-1">
        <Label htmlFor="cron-schedule">Schedule</Label>
        <Input
          id="cron-schedule"
          value={schedule}
          onChange={(event) => setSchedule(event.target.value)}
          placeholder="0 * * * *"
          className="w-44"
        />
      </div>
      <div className="space-y-1">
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
      {editing ? <Button onClick={onCancelEdit}>Cancel</Button> : null}
      <p className="w-full text-xs text-muted-foreground">
        Five fields: minute hour day month weekday. Example: 0 9 * * MON runs Mondays at 9:00.
      </p>
    </div>
  );
}