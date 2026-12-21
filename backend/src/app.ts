import cookieParser from 'cookie-parser';
import express, { Router } from 'express';
import helmet from 'helmet';
import { config } from './core/config';
import { devRouter } from './core/dev-routes';
import { errorHandler, notFoundHandler } from './core/errors/global-error-handler';
import { healthRouter } from './core/health';
import { sendSuccess } from './core/http/api-response';
import { jsonReplacer } from './core/http/json-replacer';
import { requestLogger } from './core/http/request-logger';
import { auditMiddleware } from './modules/audit/audit.middleware';
import { AuthRoutes } from './modules/auth';
import { DeploymentRoutes } from './modules/deployments';
import { ProjectRoutes } from './modules/projects';
import { WebhooksRoutes } from './modules/webhooks';
import { IncidentRoutes } from './modules/incidents';
import { AuditRoutes } from './modules/audit';
import { ReleaseRoutes } from './modules/releases';
export function createApp() {
  const app = express();
  // loopback: the dev proxy. uniquelocal: Caddy on the private Docker network.
  app.set('trust proxy', 'loopback, uniquelocal');
  app.set('json replacer', jsonReplacer);

  app.use(requestLogger);
  app.use(helmet());
  app.use(cookieParser());
  app.use('/webhooks', WebhooksRoutes);
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    sendSuccess(
      res,
      { service: 'DeployCraft API', status: 'running', health: '/api/v1/health' },
      'Welcome to the DeployCraft API',
    );
  });

  const api = Router();
  api.use(healthRouter);
  if (config.NODE_ENV !== 'production') api.use(devRouter);
  api.use(auditMiddleware);
  api.use(AuthRoutes);
  api.use(ProjectRoutes);
  api.use(DeploymentRoutes);
  api.use(ReleaseRoutes);
  api.use(IncidentRoutes);
  api.use(AuditRoutes);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler); // must stay last
  return app;
}
