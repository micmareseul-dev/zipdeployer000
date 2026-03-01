import { Router } from 'express';
import { readLimiter } from '../middleware/rate-limit.js';
import { optionalAuth } from '../middleware/auth.js';
import * as teamsController from '../controllers/teams.controller.js';

const router = Router();

// Apply rate limiting
router.use(readLimiter);

// Apply optional authentication
router.use(optionalAuth);

// Get all teams (with optional search and pagination)
router.get('/', teamsController.getTeams);

// Get team by ID (includes squad data)
router.get('/:id', teamsController.getTeamById);

export default router;
