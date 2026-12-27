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
import { sameOriginOnly } from './core/http/same-origin';
import { AdminRoutes } from './modules/admin';
import { AnalyticsRoutes } from './modules/analytics';
import { AdminAuditRoutes, AuditRoutes, auditMiddleware } from './modules/audit';
import { AuthRoutes } from './modules/auth';
import { CronsRoutes } from './modules/crons';
import { DeploymentRoutes } from './modules/deployments';
import { CaddyAskRoutes, DomainRoutes } from './modules/domains';
import { IncidentRoutes } from './modules/incidents';
import { NotificationRoutes } from './modules/notifications';
import { OverviewRoutes } from './modules/overview';
import { ProjectRoutes } from './modules/projects';
import { ReleaseRoutes } from './modules/releases';
import { WebhooksRoutes } from './modules/webhooks';
export function createApp() {
  const app = express();
  // loopback: the dev proxy. uniquelocal: Caddy on the private Docker network.
  app.set('trust proxy', 'loopback, uniquelocal');
  app.set('json replacer', jsonReplacer);

  app.use(requestLogger);
  app.use(helmet());
  app.use(cookieParser());
  app.use('/webhooks', WebhooksRoutes);
  // T50: Caddy asks here before issuing a certificate for a custom domain.
  app.use(CaddyAskRoutes);
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    sendSuccess(
      res,
      { service: 'DeployCraft API', status: 'running', health: '/api/v1/health' },
      'Welcome to the DeployCraft API',
    );
  });

  const api = Router();
  api.use(sameOriginOnly);
  api.use(healthRouter);
  if (config.NODE_ENV !== 'production') api.use(devRouter);
  api.use(auditMiddleware);
  api.use(AuthRoutes);
  api.use(ProjectRoutes);
  api.use(DeploymentRoutes);
  api.use(ReleaseRoutes);
  api.use(IncidentRoutes);
  api.use(AuditRoutes);
  api.use(AnalyticsRoutes);
  api.use(CronsRoutes);
  api.use(AdminAuditRoutes);
  api.use(AdminRoutes);
  api.use(DomainRoutes);
  api.use(NotificationRoutes);
  api.use(OverviewRoutes);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler); // must stay last
  return app;
}
