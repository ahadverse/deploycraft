import { pinoHttp } from 'pino-http';
import type { LoggedRequest, LoggedResponse } from '../../types';
import { logger } from '../logger';

function summary(req: LoggedRequest, res: LoggedResponse) {
  const url = req.originalUrl ?? req.url ?? '';
  return `${req.method} ${res.statusCode} ${url.split('?')[0]}`;
}

export const requestLogger = pinoHttp({
  logger,
  // Never log headers or query strings: they hold cookies and tokens.
  serializers: {
    req: (req: { method: string; url: string }) => ({
      method: req.method,
      url: req.url.split('?')[0],
    }),
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  customSuccessMessage: (req, res) => summary(req, res),
  customErrorMessage: (req, res) => summary(req, res),
  customSuccessObject: (_req, res: LoggedResponse, value: object) => ({
    ...value,
    errorCode: res.locals?.errorCode,
  }),
  customErrorObject: (_req, res: LoggedResponse, _err, value: object) => ({
    ...value,
    errorCode: res.locals?.errorCode,
  }),
});
