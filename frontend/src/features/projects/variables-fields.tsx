'use client';

import { Button, Input } from '@deploycraft/ui';
import { Plus, X } from 'lucide-react';
import type { ClipboardEvent } from 'react';
import { KEY_RE, parseDotEnv } from './dotenv';

export interface Variable {
  id: number;
  key: string;
  value: string;
}

let lastId = 0;
export const newVariable = (key = '', value = ''): Variable => ({ id: ++lastId, key, value });

/** What is wrong with the list, or null. Rows left empty do not count. */
export function variablesError(rows: Variable[]): string | null {
  const keys = filledVariables(rows).map((row) => row.key);
  const bad = keys.find((key) => !KEY_RE.test(key));
  if (bad !== undefined) {
    return `"${bad}" is not a variable name. Use letters, digits and _, and do not start with a digit.`;
  }
  const twice = keys.find((key, index) => keys.indexOf(key) !== index);
  return twice ? `"${twice}" is there twice.` : null;
}

export const filledVariables = (rows: Variable[]) =>
  rows.map((row) => ({ ...row, key: row.key.trim() })).filter((row) => row.key || row.value);

interface VariablesFieldsProps {
  rows: Variable[];
  onChange: (rows: Variable[]) => void;
}

/** The variables the build and the running app get. A whole .env file can be pasted at once. */
export function VariablesFields({ rows, onChange }: VariablesFieldsProps) {
  const update = (id: number, change: Partial<Variable>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)));

  const paste = (event: ClipboardEvent, id: number) => {
    const pasted = parseDotEnv(event.clipboardData.getData('text'));
    if (pasted.length === 0) return;
    event.preventDefault();
    const names = new Set(pasted.map((variable) => variable.key));
    // A pasted variable replaces the one with the same name, and the empty row it was pasted in.
    const kept = rows.filter(
      (row) => !names.has(row.key) && (row.id !== id || row.key || row.value),
    );
    onChange([...kept, ...pasted.map(({ key, value }) => newVariable(key, value))]);
  };

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div
          key={row.id}
          className="grid grid-cols-[minmax(0,1fr)_2.25rem] gap-2 border-b pb-3 last-of-type:border-b-0 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2.25rem] sm:border-b-0 sm:pb-0"
        >
          <Input
            aria-label="Name"
            className="col-span-2 font-mono sm:col-span-1"
            placeholder="DATABASE_URL"
            autoComplete="off"
            spellCheck={false}
            value={row.key}
            onPaste={(event) => paste(event, row.id)}
            onChange={(event) => update(row.id, { key: event.target.value })}
          />
          <Input
            aria-label="Value"
            className="font-mono"
            placeholder="Value"
            autoComplete="off"
            spellCheck={false}
            value={row.value}
            onChange={(event) => update(row.id, { value: event.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove"
            onClick={() => onChange(rows.filter((other) => other.id !== row.id))}
          >
            <X />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange([...rows, newVariable()])}
        >
          <Plus />
          Add variable
        </Button>
        <p className="text-xs text-muted-foreground">
          Tip: copy your whole .env file and paste it into a name field.
        </p>
      </div>
    </div>
  );
}
