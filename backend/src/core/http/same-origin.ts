import type { RequestHandler } from 'express';
import { forbidden } from '@/core/errors/app-error';

/**
 * Users' sites run on subdomains of the platform's own domain. To a browser they are the same
 * site, so SameSite cookies do not stop one of them from calling the API as its visitor. This does:
 * a browser may only change something from the app's own pages. Clients without the header
 * (scripts, tests) carry no visitor's cookies.
 */
export const sameOriginOnly: RequestHandler = (req, _res, next) => {
  const from = req.get('sec-fetch-site');
  const reads = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (reads || !from || from === 'same-origin' || from === 'none') return next();
  next(forbidden('This request came from another site'));
};
