import { createApp } from './app';
import { config } from './core/config';
import { pingDatabase, prisma } from './core/db';
import { registerProcessErrorHandlers } from './core/errors/process-error-handlers';
import { closeAllSseStreams } from './core/http/sse';
import { logger } from './core/logger';
import { closeQueues } from './core/queue';
import { closeLogStreams } from './modules/deployments/deployments.stream';

registerProcessErrorHandlers();

const server = createApp().listen(config.PORT, config.HOST, (error) => {
  if (error) {
    logger.fatal(`Cannot listen on port ${config.PORT}: ${error.message}`);
    process.exit(1);
  }
  const url = `http://localhost:${config.PORT}/api/v1`;
  logger.info({ color: ['bold', 'cyan'] }, `API ready at ${url}`);

  pingDatabase().then(
    () => logger.info({ color: 'green' }, 'Database connected'),
    () =>
      logger.error(
        'Database not reachable. Check DATABASE_URL in backend/.env, then: npm run db:setup',
      ),
  );
});

function shutdown() {
  setTimeout(() => process.exit(1), 10_000).unref();
  closeAllSseStreams();
  server.close(() => {
    void Promise.allSettled([closeQueues(), closeLogStreams(), prisma.$disconnect()]).then(() =>
      process.exit(0),
    );
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
