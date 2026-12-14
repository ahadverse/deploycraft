import { styleText } from 'node:util';
import type { LogEntry, LogStyle } from '../types';

const methodStyles: Record<string, Extract<LogStyle, string>> = {
  GET: 'cyan',
  POST: 'green',
  PUT: 'yellow',
  PATCH: 'yellow',
  DELETE: 'red',
};

const paint = (style: LogStyle, text: string) => styleText(style, text, { validateStream: false });

// Strip control characters from anything printed: a client must not be able to inject them.
const clean = (value: unknown) => {
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  return text.replace(/(?![\n\t])\p{Cc}/gu, '');
};

function statusStyle(status: number) {
  if (status >= 500) return 'red';
  if (status >= 400) return 'yellow';
  return 'green';
}

export function formatMessage(log: Record<string, unknown>, messageKey: string) {
  const { req, res, responseTime, errorCode, color } = log as LogEntry;

  if (!req || !res) {
    const message = clean(log[messageKey]);
    return color ? paint(color, message) : message;
  }

  const status = statusStyle(res.statusCode);
  return [
    paint(['bold', methodStyles[req.method] ?? 'white'], clean(req.method).padEnd(6)),
    paint(['bold', status], String(res.statusCode)),
    clean(req.url),
    responseTime === undefined ? '' : paint('gray', `${Math.round(responseTime)}ms`),
    errorCode ? paint(status, clean(errorCode)) : '',
  ]
    .filter(Boolean)
    .join(' ');
}
