import { getWebSocketService } from '../services/websocket.service.js';
import logger from './logger.js';

export type BroadcastType = 'team' | 'league' | 'match_details';

/**
 * Broadcast helper for on-demand cache misses.
 * Only call this when fresh data is fetched from external API (not on cache hits).
 */
export function broadcastOnCacheMiss(
  type: BroadcastType,
  entityId: string,
  data: any
): void {
  try {
    const wsService = getWebSocketService();

    switch (type) {
      case 'team':
        wsService.broadcastTeamUpdate(entityId, data);
        break;
      case 'league':
        wsService.broadcastLeagueUpdate(entityId, data);
        break;
      case 'match_details':
        wsService.broadcastMatchDetailsUpdate(entityId, data);
        break;
      default:
        logger.warn(`Unknown broadcast type: ${type}`);
    }

    logger.debug(`Broadcasted ${type} update for ${entityId} (on-demand cache miss)`);
  } catch (error) {
    // Don't let broadcast failures affect the main request flow
    logger.error(`Failed to broadcast ${type} update for ${entityId}:`, error);
  }
}

export default broadcastOnCacheMiss;
