import { Router } from 'express';
import { readLimiter } from '../middleware/rate-limit.js';
import * as searchController from '../controllers/search.controller.js';

const router = Router();

// Apply rate limiting
router.use(readLimiter);

// Search endpoint
router.get('/', searchController.search);

export default router;
