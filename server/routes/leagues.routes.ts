import { Router } from 'express';
import { readLimiter } from '../middleware/rate-limit.js';
import { optionalAuth } from '../middleware/auth.js';
import * as leaguesController from '../controllers/leagues.controller.js';

const router = Router();

// Apply rate limiting
router.use(readLimiter);

// Apply optional authentication
router.use(optionalAuth);

// Get all leagues (with optional search and pagination)
router.get('/', leaguesController.getLeagues);

// Get all fixtures for a league (scheduled + finished, extended date range)
router.get('/:id/fixtures', leaguesController.getLeagueFixtures);

// Get league by ID (includes standings, top scorers, etc.)
router.get('/:id', leaguesController.getLeagueById);

export default router;
