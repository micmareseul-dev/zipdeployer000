import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { authConfig } from '../config/index.js';
import { ValidationError, AuthenticationError } from '../utils/errors.js';
import { AuthCredentials } from '../../shared/types/index.js';
import * as userRepository from '../repositories/user.repository.js';
import * as tokenRepository from '../repositories/token.repository.js';
import { blacklistToken } from '../services/token-blacklist.service.js';

// Refresh token expiry (7 days)
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

/**
 * Generate access token (short-lived)
 */
function generateAccessToken(user: { id: string; email: string; username: string }): string {
  return jwt.sign(
    { id: user.id, email: user.email, username: user.username },
    authConfig.jwtSecret,
    { expiresIn: authConfig.jwtExpiresIn } as jwt.SignOptions
  );
}

/**
 * Get token expiration timestamp from JWT
 */
function getTokenExpiration(token: string): number {
  try {
    const decoded = jwt.decode(token) as { exp?: number };
    if (decoded?.exp) {
      return decoded.exp * 1000; // Convert to milliseconds
    }
  } catch {
    // Ignore decode errors
  }
  // Default: 1 hour from now
  return Date.now() + 60 * 60 * 1000;
}

/**
 * Register a new user
 */
export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, username, password }: AuthCredentials & { username: string } = req.body;

    // Validation
    if (!email || !username || !password) {
      throw new ValidationError('Email, username, and password are required');
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ValidationError('Invalid email format');
    }

    // Username validation
    if (username.length < 3 || username.length > 30) {
      throw new ValidationError('Username must be between 3 and 30 characters');
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
      throw new ValidationError('Username can only contain letters, numbers, underscores, and hyphens');
    }

    // Password validation
    if (password.length < 6) {
      throw new ValidationError('Password must be at least 6 characters');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user in database
    const user = await userRepository.createUser({
      email: email.toLowerCase().trim(),
      username: username.trim(),
      passwordHash,
    });

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = tokenRepository.generateToken();

    // Store refresh token in database
    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);
    await tokenRepository.createRefreshToken(user.id, refreshToken, refreshTokenExpiry);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          createdAt: user.createdAt,
        },
        accessToken,
        refreshToken,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Login user
 */
export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password }: AuthCredentials = req.body;

    // Validation
    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    // Find user by email
    const user = await userRepository.findUserByEmail(email.toLowerCase().trim());

    if (!user) {
      throw new AuthenticationError('Invalid email or password');
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.passwordHash);

    if (!isValidPassword) {
      throw new AuthenticationError('Invalid email or password');
    }

    // Generate tokens
    const accessToken = generateAccessToken(user);
    const refreshToken = tokenRepository.generateToken();

    // Store refresh token in database
    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);
    await tokenRepository.createRefreshToken(user.id, refreshToken, refreshTokenExpiry);

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          createdAt: user.createdAt,
        },
        accessToken,
        refreshToken,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Logout user
 */
export async function logout(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Get the access token from the Authorization header
    const authHeader = req.headers['authorization'];
    const accessToken = authHeader?.split(' ')[1];

    if (accessToken) {
      // Blacklist the access token
      const expiration = getTokenExpiration(accessToken);
      blacklistToken(accessToken, expiration);
    }

    // Get the refresh token from the request body (optional)
    const { refreshToken } = req.body;

    if (refreshToken) {
      // Revoke the refresh token
      await tokenRepository.revokeRefreshToken(refreshToken);
    }

    res.json({
      success: true,
      data: { message: 'Logged out successfully' },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get current user
 */
export async function getCurrentUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const user = await userRepository.findUserById(req.user.id);

    if (!user) {
      throw new AuthenticationError('User not found');
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        username: user.username,
        createdAt: user.createdAt,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Refresh access token using refresh token
 */
export async function refreshToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { refreshToken: oldRefreshToken } = req.body;

    if (!oldRefreshToken) {
      throw new ValidationError('Refresh token is required');
    }

    // Validate the refresh token
    const validation = await tokenRepository.validateRefreshToken(oldRefreshToken);

    if (!validation.valid || !validation.userId) {
      throw new AuthenticationError('Invalid or expired refresh token');
    }

    // Get the user
    const user = await userRepository.findUserById(validation.userId);

    if (!user) {
      throw new AuthenticationError('User not found');
    }

    // Revoke old refresh token (token rotation)
    await tokenRepository.revokeRefreshToken(oldRefreshToken);

    // Generate new tokens
    const accessToken = generateAccessToken(user);
    const newRefreshToken = tokenRepository.generateToken();

    // Store new refresh token
    const refreshTokenExpiry = new Date();
    refreshTokenExpiry.setDate(refreshTokenExpiry.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);
    await tokenRepository.createRefreshToken(user.id, newRefreshToken, refreshTokenExpiry);

    res.json({
      success: true,
      data: {
        accessToken,
        refreshToken: newRefreshToken,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Change password
 */
export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const { currentPassword, newPassword } = req.body;

    // Validation
    if (!currentPassword || !newPassword) {
      throw new ValidationError('Current password and new password are required');
    }

    if (newPassword.length < 6) {
      throw new ValidationError('New password must be at least 6 characters');
    }

    // Get the user with password
    const user = await userRepository.findUserByEmail(req.user.email);

    if (!user) {
      throw new AuthenticationError('User not found');
    }

    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.passwordHash);

    if (!isValidPassword) {
      throw new AuthenticationError('Current password is incorrect');
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    // Update password
    await userRepository.updateUserPassword(user.id, newPasswordHash);

    // Revoke all refresh tokens for security
    await tokenRepository.revokeAllUserTokens(user.id);

    res.json({
      success: true,
      data: { message: 'Password changed successfully. Please log in again.' },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
