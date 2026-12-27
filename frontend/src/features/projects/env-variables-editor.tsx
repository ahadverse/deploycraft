'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Rocket } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Select,
  Skeleton,
  Textarea,
} from '@deploycraft/ui';
import { createDeployment } from '@/features/deployments';
import { statusLabel } from '@/lib/format';
import {
  listEnvironmentVariables,
  listProjectEnvironments,
  saveEnvironmentVariables,
  type EnvVarRow,
  type ProjectEnvironment,
  type SaveEnvVarInput,
} from './api';
import { isPublic, KEY_RE, parseDotEnv } from './dotenv';

interface Row {
  rowId: string;
  key: string;
  value: string;
  isSecret: boolean;
  hadStoredSecret: boolean;
}

function newRowId() {
  return Math.random().toString(36).slice(2);
}

function rowsFromServer(vars: EnvVarRow[]): Row[] {
  return vars.map((v) => ({
    rowId: newRowId(),
    key: v.key,
    value: v.isSecret ? '' : (v.value ?? ''),
    isSecret: v.isSecret,
    hadStoredSecret: v.isSecret && v.value === null,
  }));
}

interface EnvVarsFormProps {
  projectId: number;
  envId: number;
  initialVariables: EnvVarRow[];
  currentEnv: ProjectEnvironment;
}

function EnvVarsForm({ projectId, envId, initialVariables, currentEnv }: EnvVarsFormProps) {
  const qc = useQueryClient();
  const router = useRouter();

  const [rows, setRows] = useState<Row[]>(() => rowsFromServer(initialVariables));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState<Array<{ key: string; value: string }> | null>(null);

  const saveMutation = useMutation({
    mutationFn: (variables: SaveEnvVarInput[]) => saveEnvironmentVariables(envId, variables),
    onSuccess: (savedVars) => {
      setRows(rowsFromServer(savedVars));
      setSaveOk(true);
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['env-vars', envId] });
    },
    onError: (err) => {
      setSaveOk(false);
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    },
  });

  // Variables are read while a build runs, so a saved change needs a new one.
  const redeploy = useMutation({
    mutationFn: () => createDeployment(projectId, envId),
    onSuccess: (deployment) => {
      void qc.invalidateQueries({ queryKey: ['deployments'] });
      setSaveOk(false);
      router.push(`/deployments/${deployment.id}`);
    },
  });

  const updateRow = (rowId: string, patch: Partial<Row>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
    setSaveOk(false);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { rowId: newRowId(), key: '', value: '', isSecret: false, hadStoredSecret: false },
    ]);
    setSaveOk(false);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
    setSaveOk(false);
  };

  const handlePreview = () => {
    setErrorMsg(null);
    setPreview(parseDotEnv(pasteText));
  };

  const applyPreview = () => {
    if (!preview) return;
    setRows((prev) => {
      const next = prev.map((r) => ({ ...r }));
      for (const p of preview) {
        const existing = next.find((r) => r.key === p.key);
        if (existing) {
          existing.value = p.value;
          existing.hadStoredSecret = false;
        } else {
          next.push({
            rowId: newRowId(),
            key: p.key,
            value: p.value,
            isSecret: p.value !== '' && !isPublic(p.key),
            hadStoredSecret: false,
          });
        }
      }
      return next;
    });
    setPreview(null);
    setPasteText('');
    setSaveOk(false);
  };

  const validateAndSave = () => {
    setErrorMsg(null);
    setSaveOk(false);

    const seen = new Set<string>();
    const payload: SaveEnvVarInput[] = [];

    for (const r of rows) {
      const key = r.key.trim();
      if (!KEY_RE.test(key)) {
        setErrorMsg(
          `Invalid key "${key || '(empty)'}". Use letters, digits, _; cannot start with a digit.`,
        );
        return;
      }
      if (seen.has(key)) {
        setErrorMsg(`Duplicate key "${key}".`);
        return;
      }
      seen.add(key);

      if (r.isSecret) {
        if (r.value === '' && !r.hadStoredSecret) {
          setErrorMsg(`Secret "${key}" needs a value.`);
          return;
        }
        const item: SaveEnvVarInput = { key, isSecret: true };
        if (r.value !== '') item.value = r.value;
        payload.push(item);
      } else {
        if (r.hadStoredSecret && r.value === '') {
          setErrorMsg(`Enter a value for "${key}" or keep it secret.`);
          return;
        }
        payload.push({ key, value: r.value, isSecret: false });
      }
    }

    saveMutation.mutate(payload);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">Variables for {currentEnv.name}</p>
              <p className="text-xs text-muted-foreground">
                Branch: {currentEnv.branch} · {statusLabel(currentEnv.status)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={addRow}>
                Add variable
              </Button>
              <Button type="button" onClick={validateAndSave} disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </div>

          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No environment variables yet. Add one or paste a .env below.
            </p>
          )}

          {rows.length > 0 && (
            <div className="space-y-2">
              <div className="hidden gap-2 text-xs text-muted-foreground uppercase sm:grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3.5rem_2.25rem]">
                <div>Key</div>
                <div>Value</div>
                <div className="text-center">Secret</div>
              </div>
              {rows.map((r) => (
                // On a phone the key takes a line of its own, above its value.
                <div
                  key={r.rowId}
                  className="grid grid-cols-[minmax(0,1fr)_auto_2.25rem] items-center gap-2 border-b pb-3 last:border-b-0 sm:border-b-0 sm:pb-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3.5rem_2.25rem]"
                >
                  <div className="col-span-3 sm:col-span-1">
                    <Input
                      aria-label="Key"
                      value={r.key}
                      placeholder="API_KEY"
                      onChange={(e) => updateRow(r.rowId, { key: e.target.value })}
                    />
                  </div>
                  <div>
                    <Input
                      aria-label="Value"
                      type={r.isSecret ? 'password' : 'text'}
                      value={r.value}
                      placeholder={r.hadStoredSecret ? '•••••• (unchanged)' : 'value'}
                      onChange={(e) => updateRow(r.rowId, { value: e.target.value })}
                    />
                  </div>
                  <label className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={r.isSecret}
                      onChange={(e) => updateRow(r.rowId, { isSecret: e.target.checked })}
                      className="h-4 w-4"
                    />
                    <span className="sm:sr-only">Secret</span>
                  </label>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Remove"
                      onClick={() => removeRow(r.rowId)}
                    >
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {errorMsg && <p className="text-sm text-destructive">{errorMsg}</p>}
          {saveOk && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand/5 p-4"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium">Variables saved</p>
                <p className="text-sm text-muted-foreground">
                  The site gets them with a new build. Start it now?
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  disabled={redeploy.isPending}
                  onClick={() => setSaveOk(false)}
                >
                  Later
                </Button>
                <Button disabled={redeploy.isPending} onClick={() => redeploy.mutate()}>
                  <Rocket />
                  {redeploy.isPending
                    ? 'Starting…'
                    : currentEnv.currentDeploymentId
                      ? 'Redeploy'
                      : 'Deploy'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3">
          <h2 className="text-lg font-semibold">Paste .env</h2>
          <p className="text-xs text-muted-foreground">
            KEY=VALUE lines; empty lines and # comments are skipped; surrounding quotes are removed.
          </p>
          <Textarea
            rows={6}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'NODE_ENV=production\n# comment\nAPI_URL="https://example.com"'}
          />
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handlePreview}>
              Preview
            </Button>
            {preview && preview.length > 0 && (
              <Button type="button" onClick={applyPreview}>
                Add {preview.length} row{preview.length === 1 ? '' : 's'}
              </Button>
            )}
          </div>
          {preview && preview.length === 0 && (
            <p className="text-sm text-muted-foreground">No valid KEY=VALUE lines found.</p>
          )}
          {preview && preview.length > 0 && (
            <div className="space-y-1 rounded-md border p-3 text-sm">
              {preview.map((p, idx) => (
                <div key={idx} className="flex gap-2">
                  <Badge variant="secondary">{p.key}</Badge>
                  <span className="truncate text-muted-foreground">{p.value || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function EnvVariablesEditor({ projectId }: { projectId: number }) {
  const envsQuery = useQuery({
    queryKey: ['project-envs', projectId],
    queryFn: () => listProjectEnvironments(projectId),
    enabled: projectId > 0,
  });

  const [selectedEnvId, setSelectedEnvId] = useState<number | null>(null);

  const envs = envsQuery.data ?? [];

  // Derive default during render instead of setState in useEffect.
  const defaultEnvId = (() => {
    if (envs.length === 0) return null;
    const prod = envs.find((e) => e.name === 'production');
    return (prod ?? envs[0])!.id;
  })();

  const effectiveEnvId = selectedEnvId ?? defaultEnvId;

  const varsQuery = useQuery({
    queryKey: ['env-vars', effectiveEnvId],
    queryFn: () => listEnvironmentVariables(effectiveEnvId as number),
    enabled: effectiveEnvId != null,
  });

  const currentEnv = envs.find((e) => e.id === effectiveEnvId);

  if (envsQuery.isLoading) {
    return <Skeleton className="h-40 w-full" />;
  }

  if (envsQuery.isError) {
    return (
      <Card>
        <CardContent className="space-y-3">
          <p className="text-destructive">
            Could not load environments:{' '}
            {envsQuery.error instanceof Error ? envsQuery.error.message : 'Unknown error'}
          </p>
          <Button onClick={() => void envsQuery.refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  if (envs.length === 0) {
    return (
      <Card>
        <CardContent className="text-sm text-muted-foreground">
          No environments found for this project.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-2">
          <Label htmlFor="env-select">Environment</Label>
          <Select
            id="env-select"
            value={effectiveEnvId ?? ''}
            onChange={(e) => {
              setSelectedEnvId(Number(e.target.value));
            }}
            className="w-full max-w-sm"
          >
            {envs.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.branch})
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {varsQuery.isLoading && <Skeleton className="h-24 w-full" />}

      {varsQuery.isError && (
        <Card>
          <CardContent className="space-y-2 text-sm">
            <p className="text-destructive">
              Could not load variables:{' '}
              {varsQuery.error instanceof Error ? varsQuery.error.message : 'Unknown error'}
            </p>
            <Button variant="outline" onClick={() => void varsQuery.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {!varsQuery.isLoading &&
        !varsQuery.isError &&
        varsQuery.data &&
        effectiveEnvId != null &&
        currentEnv && (
          <EnvVarsForm
            key={effectiveEnvId}
            projectId={projectId}
            envId={effectiveEnvId}
            initialVariables={varsQuery.data}
            currentEnv={currentEnv}
          />
        )}
    </div>
  );
}
