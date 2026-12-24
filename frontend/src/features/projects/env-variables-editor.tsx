'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Label,
  Skeleton,
  Textarea,
} from '@deploycraft/ui';
import {
  listEnvironmentVariables,
  listProjectEnvironments,
  saveEnvironmentVariables,
  type EnvVarRow,
  type SaveEnvVarInput,
} from './api';

interface Row {
  rowId: string;
  key: string;
  value: string;
  isSecret: boolean;
  hadStoredSecret: boolean;
}

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function newRowId() {
  return Math.random().toString(36).slice(2);
}

function parseDotEnv(text: string): Array<{ key: string; value: string }> {
  const out: Array<{ key: string; value: string }> = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out.push({ key, value });
  }
  return out;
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
  envId: number;
  initialVariables: EnvVarRow[];
  currentEnv: { name: string; branch: string; status: string };
}

function EnvVarsForm({ envId, initialVariables, currentEnv }: EnvVarsFormProps) {
  const qc = useQueryClient();

  const [rows, setRows] = useState<Row[]>(() => rowsFromServer(initialVariables));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [preview, setPreview] = useState<Array<{ key: string; value: string }> | null>(null);

  const saveMutation = useMutation({
    mutationFn: (variables: SaveEnvVarInput[]) => saveEnvironmentVariables(envId, variables),
    onSuccess: (savedVars) => {
      setRows(rowsFromServer(savedVars));
      setSaveOk('Saved');
      setErrorMsg(null);
      void qc.invalidateQueries({ queryKey: ['env-vars', envId] });
    },
    onError: (err) => {
      setSaveOk(null);
      setErrorMsg(err instanceof Error ? err.message : 'Save failed');
    },
  });

  const updateRow = (rowId: string, patch: Partial<Row>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
    setSaveOk(null);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { rowId: newRowId(), key: '', value: '', isSecret: false, hadStoredSecret: false },
    ]);
    setSaveOk(null);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
    setSaveOk(null);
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
            isSecret: false,
            hadStoredSecret: false,
          });
        }
      }
      return next;
    });
    setPreview(null);
    setPasteText('');
    setSaveOk(null);
  };

  const validateAndSave = () => {
    setErrorMsg(null);
    setSaveOk(null);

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
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">Variables for {currentEnv.name}</p>
              <p className="text-xs text-muted-foreground">
                Branch: {currentEnv.branch} · Status: {currentEnv.status}
              </p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={addRow}>
                Add variable
              </Button>
              <Button
                type="button"
                onClick={validateAndSave}
                disabled={saveMutation.isPending}
              >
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
              <div className="grid grid-cols-12 gap-2 text-xs uppercase text-muted-foreground">
                <div className="col-span-4">Key</div>
                <div className="col-span-6">Value</div>
                <div className="col-span-1 text-center">Secret</div>
                <div className="col-span-1" />
              </div>
              {rows.map((r) => (
                <div key={r.rowId} className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-4">
                    <Input
                      value={r.key}
                      placeholder="API_KEY"
                      onChange={(e) => updateRow(r.rowId, { key: e.target.value })}
                    />
                  </div>
                  <div className="col-span-6">
                    <Input
                      type={r.isSecret ? 'password' : 'text'}
                      value={r.value}
                      placeholder={r.hadStoredSecret ? '•••••• (unchanged)' : 'value'}
                      onChange={(e) => updateRow(r.rowId, { value: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1 flex justify-center">
                    <input
                      type="checkbox"
                      checked={r.isSecret}
                      onChange={(e) => updateRow(r.rowId, { isSecret: e.target.checked })}
                      className="h-4 w-4"
                      aria-label="Secret"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button type="button" variant="outline" onClick={() => removeRow(r.rowId)}>
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {errorMsg && <p className="text-sm text-destructive">{errorMsg}</p>}
          {saveOk && <p className="text-sm text-green-600">{saveOk}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-6">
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
        <CardContent className="space-y-3 p-6">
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
        <CardContent className="p-6 text-sm text-muted-foreground">
          No environments found for this project.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-2 p-6">
          <Label htmlFor="env-select">Environment</Label>
          <select
            id="env-select"
            value={effectiveEnvId ?? ''}
            onChange={(e) => {
              setSelectedEnvId(Number(e.target.value));
            }}
            className="h-10 w-full max-w-sm rounded-md border border-input bg-background px-3 text-sm"
          >
            {envs.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.branch})
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {varsQuery.isLoading && <Skeleton className="h-24 w-full" />}

      {varsQuery.isError && (
        <Card>
          <CardContent className="space-y-2 p-6 text-sm">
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

      {!varsQuery.isLoading && !varsQuery.isError && varsQuery.data && effectiveEnvId != null && currentEnv && (
        <EnvVarsForm
          key={effectiveEnvId}
          envId={effectiveEnvId}
          initialVariables={varsQuery.data}
          currentEnv={currentEnv}
        />
      )}
    </div>
  );
}