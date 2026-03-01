import { Router } from 'express';
import { authLimiter } from '../middleware/rate-limit.js';
import { authenticateToken } from '../middleware/auth.js';
import * as authController from '../controllers/auth.controller.js';

const router = Router();

// Apply rate limiting to auth routes
router.use(authLimiter);

// Register new user
router.post('/register', authController.register);

// Login
router.post('/login', authController.login);

// Logout
router.post('/logout', authenticateToken, authController.logout);

// Get current user
router.get('/me', authenticateToken, authController.getCurrentUser);

// Refresh token
router.post('/refresh', authController.refreshToken);

// Change password
router.post('/change-password', authenticateToken, authController.changePassword);

export default router;
