import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.js';
import * as favoritesController from '../controllers/favorites.controller.js';
import * as settingsController from '../controllers/settings.controller.js';

const router = Router();

// All user routes require authentication
router.use(authenticateToken);

// Favorites routes
router.get('/favorites', favoritesController.getFavorites);
router.put('/favorites/sync', favoritesController.syncFavorites);
router.post('/favorites/:type', favoritesController.addFavorite);
router.delete('/favorites/:type/:entityId', favoritesController.removeFavorite);

// Settings routes (replaces old preferences routes)
router.get('/settings', settingsController.getSettings);
router.patch('/settings', settingsController.updateSettings);

export default router;
