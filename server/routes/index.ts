import { Router } from 'express';
import authRoutes from './auth.routes.js';
import matchesRoutes from './matches.routes.js';
import searchRoutes from './search.routes.js';
import teamsRoutes from './teams.routes.js';
import leaguesRoutes from './leagues.routes.js';
import userRoutes from './user.routes.js';
import { getCacheService } from '../services/cache.service.js';
import { getPollingService } from '../services/polling.service.js';
import { getWebSocketService } from '../services/websocket.service.js';
import { config } from '../config/index.js';

const router = Router();

// Health check endpoint
router.get('/health', (req, res) => {
  const pollingService = getPollingService();
  const status = pollingService.warmingUp ? 'warming_up' : 'healthy';

  const response: Record<string, unknown> = {
    success: true,
    data: {
      status,
      timestamp: new Date().toISOString(),
    },
  };

  // Only expose detailed stats in development
  if (config.nodeEnv === 'development') {
    const data = response.data as Record<string, unknown>;
    data.uptime = process.uptime();
    data.cache = getCacheService().getStats();
    data.polling = pollingService.getStatus();
    data.websocket = {
      enabled: true,
      clients: getWebSocketService().getClientCount(),
    };
  }

  res.json(response);
});

// API routes
router.use('/auth', authRoutes);
router.use('/matches', matchesRoutes);
router.use('/search', searchRoutes);
router.use('/teams', teamsRoutes);
router.use('/leagues', leaguesRoutes);
router.use('/user', userRoutes);

export default router;
