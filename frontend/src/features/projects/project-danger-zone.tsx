'use client';

import type { Project } from '@deploycraft/shared';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Input,
  Label,
} from '@deploycraft/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deleteProject } from './api';

/** T37: deletes the project once its name is typed. */
export function ProjectDangerZone({ project }: { project: Project }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');

  const remove = useMutation({
    mutationFn: () => deleteProject(project.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['project', project.id] });
      // Its deployments, releases and the rest are on other pages too.
      void queryClient.invalidateQueries({ refetchType: 'none' });
      router.push('/projects');
    },
  });

  return (
    <Card className="ring-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">Danger zone</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Deleting takes the site offline and removes everything of this project: its address and
          domains, environment variables, deployments, logs, releases, incidents, crons and
          analytics. The GitHub repository is not touched. This cannot be undone.
        </p>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Delete project
        </Button>
        <ConfirmDialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setTyped('');
          }}
          title="Delete this project?"
          description={
            <>
              The site goes offline and all data of the project is deleted. Type{' '}
              <strong>{project.name}</strong> to confirm.
            </>
          }
          confirmLabel="Delete project"
          destructive
          pending={remove.isPending}
          disabled={typed !== project.name}
          error={remove.error?.message}
          onConfirm={() => remove.mutate()}
        >
          <div className="space-y-1">
            <Label htmlFor="confirm-project-name">Project name</Label>
            <Input
              id="confirm-project-name"
              value={typed}
              autoComplete="off"
              onChange={(e) => setTyped(e.target.value)}
            />
          </div>
        </ConfirmDialog>
      </CardContent>
    </Card>
  );
}
