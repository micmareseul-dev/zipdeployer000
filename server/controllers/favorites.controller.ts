import { Request, Response, NextFunction } from 'express';
import { ValidationError, AuthenticationError } from '../utils/errors.js';
import * as favoritesRepository from '../repositories/favorites.repository.js';

const VALID_FAVORITE_TYPES = ['team', 'league', 'match', 'player'] as const;

/**
 * Get all favorites for the current user
 */
export async function getFavorites(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const favorites = await favoritesRepository.getUserFavorites(req.user.id);

    res.json({
      success: true,
      data: favorites,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Sync favorites - merge client favorites with server favorites
 */
export async function syncFavorites(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const { teams, leagues, matches } = req.body;

    // Validate input arrays
    const validateItems = (items: unknown): items is Array<{ entityId: string; metadata?: Record<string, unknown> }> => {
      if (!Array.isArray(items)) return false;
      return items.every(
        item =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as Record<string, unknown>).entityId === 'string'
      );
    };

    if (teams !== undefined && !validateItems(teams)) {
      throw new ValidationError('Invalid teams format');
    }
    if (leagues !== undefined && !validateItems(leagues)) {
      throw new ValidationError('Invalid leagues format');
    }
    if (matches !== undefined && !validateItems(matches)) {
      throw new ValidationError('Invalid matches format');
    }

    const result = await favoritesRepository.syncFavorites(req.user.id, {
      teams,
      leagues,
      matches,
    });

    res.json({
      success: true,
      data: result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Add a single favorite
 */
export async function addFavorite(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const { type } = req.params;
    const { entityId, metadata } = req.body;

    // Validate type
    if (!VALID_FAVORITE_TYPES.includes(type as typeof VALID_FAVORITE_TYPES[number])) {
      throw new ValidationError(`Invalid favorite type. Must be one of: ${VALID_FAVORITE_TYPES.join(', ')}`);
    }

    // Validate entityId
    if (!entityId || typeof entityId !== 'string') {
      throw new ValidationError('entityId is required and must be a string');
    }

    await favoritesRepository.addFavorite(
      req.user.id,
      type as favoritesRepository.FavoriteType,
      entityId,
      metadata
    );

    res.json({
      success: true,
      data: { message: `${type} favorite added successfully` },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Remove a single favorite
 */
export async function removeFavorite(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AuthenticationError();
    }

    const { type, entityId } = req.params;

    // Validate type
    if (!VALID_FAVORITE_TYPES.includes(type as typeof VALID_FAVORITE_TYPES[number])) {
      throw new ValidationError(`Invalid favorite type. Must be one of: ${VALID_FAVORITE_TYPES.join(', ')}`);
    }

    // Validate entityId
    if (!entityId) {
      throw new ValidationError('entityId is required');
    }

    await favoritesRepository.removeFavorite(
      req.user.id,
      type as favoritesRepository.FavoriteType,
      entityId
    );

    res.json({
      success: true,
      data: { message: `${type} favorite removed successfully` },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
