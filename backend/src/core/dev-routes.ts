import { Router } from 'express';
import { openSse } from './http/sse';

export const devRouter = Router();

devRouter.get('/dev/sse', (req, res) => {
  const stream = openSse(req, res);
  let count = Number(stream.lastEventId) || 0;

  const timer = setInterval(() => {
    count += 1;
    stream.send('tick', { count, at: new Date().toISOString() }, count);
  }, 1_000);
  stream.onClose(() => clearInterval(timer));
});
