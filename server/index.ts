import express, { Express } from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { config, validateConfig } from './config/index.js';
import logger, { httpLogStream } from './utils/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { apiLimiter } from './middleware/rate-limit.js';
import routes from './routes/index.js';
import { getPollingService } from './services/polling.service.js';
import { getWebSocketService } from './services/websocket.service.js';
import { initializeDatabase, closeDatabase } from './db/index.js';
import { scheduleTokenCleanup, stopTokenCleanup } from './services/token-blacklist.service.js';
import { startTennisPointsPolling, stopTennisPointsPolling } from './services/tennis-points.service.js';

validateConfig();

initializeDatabase();

const app: Express = express();
app.set('trust proxy', 1);

const httpServer = createServer(app);

app.use(helmet({
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin: config.corsOrigins,
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use(cookieParser());

if (config.nodeEnv === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined', { stream: httpLogStream }));
}

app.use('/api', apiLimiter, routes);

const wsService = getWebSocketService();
wsService.initialize(httpServer);

const pollingService = getPollingService();

async function startServer() {
  if (config.nodeEnv === 'development') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(compression());
    app.use(express.static('dist/public'));

    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) {
        res.sendFile('index.html', { root: 'dist/public' });
      }
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  httpServer.listen(config.port, '0.0.0.0', () => {
    logger.info(`Server running on port ${config.port} in ${config.nodeEnv} mode`);
    logger.info(`WebSocket server initialized with ${wsService.getClientCount()} clients`);

    wsService.startPingInterval();
    scheduleTokenCleanup();
    logger.info('Token cleanup scheduler started');

    if (config.apiUrl) {
      logger.info('Starting polling service...');
      pollingService.start();
      // TODO: Re-enable for multi-sport launch
      // startTennisPointsPolling();
    } else {
      logger.warn('External API URL not configured - polling service not started');
      logger.warn('Set EXTERNAL_API_URL in .env to enable data polling');
    }
  });
}

startServer();

process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  pollingService.stop();
  stopTennisPointsPolling();
  stopTokenCleanup();
  wsService.shutdown();
  closeDatabase();

  httpServer.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  pollingService.stop();
  stopTennisPointsPolling();
  stopTokenCleanup();
  wsService.shutdown();
  closeDatabase();

  httpServer.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

export default app;
