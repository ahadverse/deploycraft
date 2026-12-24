'use client';

import { Button, ConfirmDialog, Label, Textarea } from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { runDeploymentAction, type DeploymentAction, type DeploymentDetail } from './api';

const COPY: Record<DeploymentAction, { label: string; title: string; text: string }> = {
  cancel: {
    label: 'Cancel',
    title: 'Cancel this deployment?',
    text: 'The build stops now and the deployment is marked cancelled.',
  },
  retry: {
    label: 'Retry',
    title: 'Retry this deployment?',
    text: 'A new deployment builds the same commit again.',
  },
  redeploy: {
    label: 'Redeploy',
    title: 'Redeploy this commit?',
    text: 'A new deployment builds and releases the same commit.',
  },
  rollback: {
    label: 'Roll back to this',
    title: 'Roll back to this deployment?',
    text: 'Traffic moves back to this deployment. The live one is marked rolled back.',
  },
};

/** T32: the actions the deployment's status allows, each behind a confirmation. */
export function DeploymentActions({ deployment: d }: { deployment: DeploymentDetail }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<DeploymentAction>();
  const [reason, setReason] = useState('');

  const running = d.status === 'PENDING' || d.status === 'BUILDING';
  const live = d.environment.currentDeploymentId === d.id;
  const allowed: DeploymentAction[] = [];
  if (running) allowed.push('cancel');
  if (d.status === 'FAILED' || d.status === 'CANCELLED') allowed.push('retry');
  if (!running) allowed.push('redeploy');
  if (d.status === 'SUCCESS' && d.hasImage && !live && d.environment.currentDeploymentId) {
    allowed.push('rollback');
  }

  const mutation = useMutation({
    mutationFn: (chosen: DeploymentAction) => runDeploymentAction(d.id, chosen, reason.trim()),
    onSuccess: (result, chosen) => {
      setAction(undefined);
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['deployments'] });
      void queryClient.invalidateQueries({ queryKey: ['deployment', d.id] });
      // Every action but cancel makes a new deployment: follow it.
      if (chosen !== 'cancel') router.push(`/deployments/${result.id}`);
    },
  });

  if (allowed.length === 0) return null;
  const copy = action ? COPY[action] : undefined;

  return (
    <div className="flex flex-wrap gap-2">
      {allowed.map((name) => (
        <Button
          key={name}
          variant={name === 'cancel' || name === 'rollback' ? 'destructive' : 'outline'}
          onClick={() => {
            mutation.reset();
            setAction(name);
          }}
        >
          {COPY[name].label}
        </Button>
      ))}
      <ConfirmDialog
        open={Boolean(action)}
        onOpenChange={(open) => !open && setAction(undefined)}
        title={copy?.title ?? ''}
        description={copy?.text}
        confirmLabel={copy?.label}
        destructive={action === 'cancel' || action === 'rollback'}
        pending={mutation.isPending}
        disabled={action === 'rollback' && !reason.trim()}
        error={mutation.error?.message}
        onConfirm={() => action && mutation.mutate(action)}
      >
        {action === 'rollback' && (
          <div className="space-y-2">
            <Label htmlFor="rollback-reason">Reason</Label>
            <Textarea
              id="rollback-reason"
              value={reason}
              maxLength={1000}
              placeholder="Why are you rolling back?"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
