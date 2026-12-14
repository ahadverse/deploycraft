import type { styleText } from 'node:util';

export type LogStyle = Parameters<typeof styleText>[0];

export interface LogEntry {
  req?: { method: string; url: string };
  res?: { statusCode: number };
  responseTime?: number;
  errorCode?: string;
  color?: LogStyle;
}
