import { Request, Response, NextFunction } from 'express';
import { ValidationError, AuthenticationError } from '../utils/errors.js';
import * as settingsRepository from '../repositories/settings.repository.js';
import type { DeepPartial, UserSettings } from '../../shared/types/settings.js';

const VALID_LANGUAGES = ['en', 'ru'] as const;

/**
 * Validate display settings
 */
function validateDisplaySettings(display: unknown): void {
  if (display === undefined || display === null) return;

  if (typeof display !== 'object') {
    throw new ValidationError('display must be an object');
  }

  const d = display as Record<string, unknown>;

  if (d.showOdds !== undefined && typeof d.showOdds !== 'boolean') {
    throw new ValidationError('display.showOdds must be a boolean');
  }

  if (d.language !== undefined && !VALID_LANGUAGES.includes(d.language as 'en' | 'ru')) {
    throw new ValidationError(`display.language must be one of: ${VALID_LANGUAGES.join(', ')}`);
  }

  if (d.timezone !== undefined && typeof d.timezone !== 'string') {
    throw new ValidationError('display.timezone must be a string');
  }
}

/**
 * Validate notification settings
 */
function validateNotificationSettings(notifications: unknown): void {
  if (notifications === undefined || notifications === null) return;

  if (typeof notifications !== 'object') {
    throw new ValidationError('notifications must be an object');
  }

  const validKeys = ['matchStart', 'goals', 'finalScore', 'email', 'push', 'inApp'];
  const n = notifications as Record<string, unknown>;

  for (const [key, value] of Object.entries(n)) {
    if (!validKeys.includes(key)) {
      throw new ValidationError(`Invalid notification key: ${key}. Valid keys are: ${validKeys.join(', ')}`);
    }
    if (typeof value !== 'boolean') {
      throw new ValidationError(`notifications.${key} must be a boolean`);
    }
  }
}

/**
 * Validate privacy settings
 */
function validatePrivacySettings(privacy: unknown): void {
  if (privacy === undefined || privacy === null) return;

  if (typeof privacy !== 'object') {
    throw new ValidationError('privacy must be an object');
  }

  const validKeys = ['marketingConsent'];
  const p = privacy as Record<string, unknown>;

  for (const [key, value] of Object.entries(p)) {
    if (!validKeys.includes(key)) {
      throw new ValidationError(`Invalid privacy key: ${key}. Valid keys are: ${validKeys.join(', ')}`);
    }
    if (typeof value !== 'boolean') {
      throw new ValidationError(`privacy.${key} must be a boolean`);
    }
  }
}

/**
 * Get user settings
 */
export async function getSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const settings = await settingsRepository.getUserSettings(req.user.id);

    res.json({
      success: true,
      data: settings,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update user settings (partial update)
 */
export async function updateSettings(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const { display, notifications, privacy } = req.body;

    // Validate each section if present
    validateDisplaySettings(display);
    validateNotificationSettings(notifications);
    validatePrivacySettings(privacy);

    // Build partial updates
    const updates: DeepPartial<UserSettings> = {};

    if (display) {
      updates.display = display;
    }
    if (notifications) {
      updates.notifications = notifications;
    }
    if (privacy) {
      updates.privacy = privacy;
    }

    const updatedSettings = await settingsRepository.updateUserSettings(req.user.id, updates);

    res.json({
      success: true,
      data: updatedSettings,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
