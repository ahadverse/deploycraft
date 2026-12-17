import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export interface RunOptions {
  cwd?: string;
  /** Added to the worker's own environment. */
  env?: Record<string, string>;
  /** Kills the command when aborted. */
  signal?: AbortSignal;
  onLine?: (line: string) => void;
}

export type Run = (command: string, args: string[], options?: RunOptions) => Promise<void>;

/** Runs a command without a shell, so no argument is ever read as shell syntax. */
export const run: Run = (command, args, { cwd, env, signal, onLine } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: env && { ...process.env, ...env },
      signal,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on('line', (line) => onLine?.(line));
    }
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`"${command} ${args[0]}" exited with code ${code}`));
    });
  });
