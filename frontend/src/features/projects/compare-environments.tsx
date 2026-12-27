'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, CardContent, Label, Skeleton } from '@deploycraft/ui';
import { compareEnvironments, listProjectEnvironments } from './api';

export function CompareEnvironments({ projectId }: { projectId: number }) {
  const envsQuery = useQuery({
    queryKey: ['project-envs', projectId],
    queryFn: () => listProjectEnvironments(projectId),
    enabled: projectId > 0,
  });

  const envs = envsQuery.data ?? [];
  const [aChoice, setAChoice] = useState<number | null>(null);
  const [bChoice, setBChoice] = useState<number | null>(null);

  const defaultA = envs[0]?.id ?? null;
  const a = aChoice != null && envs.some((e) => e.id === aChoice) ? aChoice : defaultA;

  const b = (() => {
    if (bChoice != null && bChoice !== a && envs.some((e) => e.id === bChoice)) {
      return bChoice;
    }
    const alt = envs.find((e) => e.id !== a);
    return alt ? alt.id : null;
  })();

  const envAName = envs.find((e) => e.id === a)?.name ?? 'A';
  const envBName = envs.find((e) => e.id === b)?.name ?? 'B';

  const compareQuery = useQuery({
    queryKey: ['env-compare', projectId, a, b],
    queryFn: () => compareEnvironments(projectId, a as number, b as number),
    enabled: a != null && b != null && a !== b,
  });

  if (envsQuery.isLoading) return <Skeleton className="h-40 w-full" />;

  if (envsQuery.isError) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <p className="text-destructive">
            Could not load environments:{' '}
            {envsQuery.error instanceof Error ? envsQuery.error.message : 'Unknown error'}
          </p>
          <Button variant="outline" onClick={() => void envsQuery.refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  if (envs.length < 2) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          At least two environments are needed to compare.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-4 p-6 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="compare-a">Environment A</Label>
            <select
              id="compare-a"
              value={a ?? ''}
              onChange={(e) => setAChoice(Number(e.target.value))}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {envs.map((e) => (
                <option key={e.id} value={e.id}>{e.name} ({e.branch})</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="compare-b">Environment B</Label>
            <select
              id="compare-b"
              value={b ?? ''}
              onChange={(e) => setBChoice(Number(e.target.value))}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {envs.map((e) => (
                <option key={e.id} value={e.id} disabled={e.id === a}>
                  {e.name} ({e.branch})
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {compareQuery.isLoading && <Skeleton className="h-40 w-full" />}

      {compareQuery.isError && (
        <Card>
          <CardContent className="space-y-3 p-6">
            <p className="text-destructive">
              Could not compare:{' '}
              {compareQuery.error instanceof Error ? compareQuery.error.message : 'Unknown error'}
            </p>
            <Button variant="outline" onClick={() => void compareQuery.refetch()}>Retry</Button>
          </CardContent>
        </Card>
      )}

      {compareQuery.data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardContent className="space-y-2 p-4">
              <h3 className="font-semibold">Only in {envAName}</h3>
              {compareQuery.data.onlyInA.length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                compareQuery.data.onlyInA.map((item) => (
                  <div key={item.key} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 font-mono break-all">{item.key}</span>
                    {item.isSecret && <Badge variant="secondary">secret</Badge>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-2 p-4">
              <h3 className="font-semibold">In both</h3>
              {compareQuery.data.inBoth.length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                compareQuery.data.inBoth.map((item) => (
                  <div key={item.key} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 font-mono break-all">{item.key}</span>
                    {item.isSecret && <Badge variant="secondary">secret</Badge>}
                    {!item.isSecret && item.differs && (
                      <Badge variant="destructive">differs</Badge>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-2 p-4">
              <h3 className="font-semibold">Only in {envBName}</h3>
              {compareQuery.data.onlyInB.length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                compareQuery.data.onlyInB.map((item) => (
                  <div key={item.key} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="min-w-0 font-mono break-all">{item.key}</span>
                    {item.isSecret && <Badge variant="secondary">secret</Badge>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}