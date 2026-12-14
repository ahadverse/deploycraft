import type { Request, Response } from 'express';
import { jsonReplacer } from './json-replacer';

const HEARTBEAT_MS = 25_000;
const RETRY_MS = 3_000;
const openStreams = new Set<Response>();

export interface SseStream {
  /** After a reconnect, resume from the event after this one. */
  readonly lastEventId: string | undefined;
  send(event: string, data: unknown, id?: string | number): void;
  onClose(listener: () => void): void;
  close(): void;
}

/** Check permissions before calling this: an open stream cannot return a JSON error. */
export function openSse(req: Request, res: Response): SseStream {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    // Keep no-transform: without it proxies buffer the events.
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: ${RETRY_MS}\n\n`);

  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  openStreams.add(res);
  res.on('close', () => {
    clearInterval(heartbeat);
    openStreams.delete(res);
  });

  return {
    lastEventId: req.get('last-event-id'),
    send(event, data, id) {
      if (res.writableEnded) return;
      const idLine = id === undefined ? '' : `id: ${id}\n`;
      res.write(`${idLine}event: ${event}\ndata: ${JSON.stringify(data, jsonReplacer)}\n\n`);
    },
    onClose(listener) {
      res.on('close', listener);
    },
    close() {
      res.end();
    },
  };
}

export function closeAllSseStreams() {
  for (const res of openStreams) res.end();
}
