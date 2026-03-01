import { Router } from 'express';
import { readLimiter } from '../middleware/rate-limit.js';
import { optionalAuth } from '../middleware/auth.js';
import { authenticateToken } from '../middleware/auth.js';
import * as matchesController from '../controllers/matches.controller.js';

const router = Router();

// Apply rate limiting
router.use(readLimiter);

// Apply optional authentication (for favorites, etc.)
router.use(optionalAuth);

// Get all matches (with filters)
router.get('/', matchesController.getMatches);

// Get live matches
router.get('/live', matchesController.getLiveMatches);

// Get finished matches
router.get('/finished', matchesController.getFinishedMatches);

// Get scheduled matches
router.get('/scheduled', matchesController.getScheduledMatches);

// Get matches by specific date on-demand (fetches from API if not cached)
router.get('/by-date/:date', matchesController.getMatchesByDateOnDemand);

// Get match details (must be before /:id to avoid route collision)
router.get('/:id/details', matchesController.getMatchDetails);

// Get match odds
router.get('/:id/odds', matchesController.getMatchOdds);

// Get match by ID
router.get('/:id', matchesController.getMatchById);

// Get matches by league
router.get('/league/:leagueId', matchesController.getMatchesByLeague);

// Get matches by team
router.get('/team/:teamId', matchesController.getMatchesByTeam);

// Get matches by date
router.get('/date/:date', matchesController.getMatchesByDate);

// Score correction (requires authentication)
router.post('/:matchId/correction/enable', authenticateToken, matchesController.enableMatchCorrection);
router.post('/:matchId/correction/apply', authenticateToken, matchesController.applyMatchCorrection);

export default router;
