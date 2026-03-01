import { WebSocket, WebSocketServer } from 'ws';
import { Server as HTTPServer } from 'http';
import { WebSocketMessage } from '../types/index.js';
import logger from '../utils/logger.js';

export class WebSocketService {
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();
  private messageRates: Map<WebSocket, { count: number; resetTime: number }> = new Map();
  private pingIntervalId: ReturnType<typeof setInterval> | null = null;

  /**
   * Initialize WebSocket server on a specific path to avoid conflicts with Vite HMR.
   */
  initialize(server: HTTPServer): void {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 1024 * 10,
    });

    this.wss.on('connection', (ws: WebSocket) => {
      this.handleConnection(ws);
    });

    logger.info('WebSocket server initialized on path /ws');
  }

  /**
   * Handle new WebSocket connection
   */
  private handleConnection(ws: WebSocket): void {
    this.clients.add(ws);
    (ws as any).isAlive = true;
    logger.info(`New WebSocket client connected. Total clients: ${this.clients.size}`);

    this.sendToClient(ws, {
      type: 'connection_status',
      matchId: 'system',
      data: { message: 'Connected to XScore WebSocket server', status: 'connected' },
      timestamp: new Date().toISOString(),
    });

    ws.on('message', (message: Buffer) => {
      (ws as any).isAlive = true;
      this.handleMessage(ws, message);
    });

    ws.on('close', () => {
      this.clients.delete(ws);
      this.messageRates.delete(ws);
      logger.info(`WebSocket client disconnected. Total clients: ${this.clients.size}`);
    });

    ws.on('error', (error) => {
      logger.error('WebSocket error:', error);
      this.clients.delete(ws);
      this.messageRates.delete(ws);
    });

    ws.on('pong', () => {
      (ws as any).isAlive = true;
    });
  }

  /**
   * Start server-side ping interval to keep connections alive through proxies
   */
  startPingInterval(): void {
    if (this.pingIntervalId) return; // guard against duplicate calls
    this.pingIntervalId = setInterval(() => {
      this.clients.forEach((ws) => {
        if ((ws as any).isAlive === false) {
          ws.terminate();
          return;
        }
        (ws as any).isAlive = false;
        ws.ping();
      });
    }, 10000);
  }

  /**
   * Handle incoming messages from clients
   */
  private handleMessage(ws: WebSocket, message: Buffer): void {
    // Rate limiting: max 10 messages per second per connection
    const MAX_MESSAGES_PER_SECOND = 10;
    const now = Date.now();

    let rate = this.messageRates.get(ws);
    if (!rate || now > rate.resetTime) {
      rate = { count: 0, resetTime: now + 1000 };
      this.messageRates.set(ws, rate);
    }

    rate.count++;
    if (rate.count > MAX_MESSAGES_PER_SECOND) {
      this.sendToClient(ws, {
        type: 'error',
        matchId: 'system',
        data: { message: 'Rate limit exceeded' },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const data = JSON.parse(message.toString());
      logger.debug('Received WebSocket message:', data);

      // Handle different message types
      switch (data.type) {
        case 'subscribe':
          // Handle subscription to specific matches/leagues
          this.handleSubscription(ws, data);
          break;
        case 'unsubscribe':
          // Handle unsubscription
          this.handleUnsubscription(ws, data);
          break;
        case 'ping':
          // Respond to ping
          this.sendToClient(ws, {
            type: 'pong',
            matchId: 'system',
            data: {},
            timestamp: new Date().toISOString(),
          });
          break;
        default:
          logger.warn('Unknown message type:', data.type);
      }
    } catch (error) {
      logger.error('Failed to parse WebSocket message:', error);
    }
  }

  /**
   * Handle subscription requests
   */
  private handleSubscription(ws: WebSocket, data: any): void {
    // Store subscription info on the WebSocket object
    // In production, you'd want a more sophisticated subscription management system
    (ws as any).subscriptions = (ws as any).subscriptions || new Set();
    (ws as any).subscriptions.add(data.matchId || data.leagueId);

    logger.debug(`Client subscribed to: ${data.matchId || data.leagueId}`);
  }

  /**
   * Handle unsubscription requests
   */
  private handleUnsubscription(ws: WebSocket, data: any): void {
    if ((ws as any).subscriptions) {
      (ws as any).subscriptions.delete(data.matchId || data.leagueId);
    }

    logger.debug(`Client unsubscribed from: ${data.matchId || data.leagueId}`);
  }

  /**
   * Send message to a specific client
   */
  private sendToClient(ws: WebSocket, message: any): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Broadcast message to all connected clients
   */
  broadcast(message: WebSocketMessage): void {
    const payload = JSON.stringify(message);

    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });

    logger.debug(`Broadcasted ${message.type} to ${this.clients.size} clients`);
  }

  /**
   * Send message to clients subscribed to a specific match
   */
  broadcastToMatch(matchId: string, message: WebSocketMessage): void {
    const payload = JSON.stringify(message);
    let sentCount = 0;

    this.clients.forEach((client) => {
      const subscriptions = (client as any).subscriptions;
      if (
        client.readyState === WebSocket.OPEN &&
        subscriptions &&
        subscriptions.has(matchId)
      ) {
        client.send(payload);
        sentCount++;
      }
    });

    logger.debug(`Sent ${message.type} for match ${matchId} to ${sentCount} subscribers`);
  }

  /**
   * Send match update
   */
  sendMatchUpdate(matchId: string, data: any): void {
    this.broadcastToMatch(matchId, {
      type: 'match_update',
      matchId,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Send goal notification
   */
  sendGoal(matchId: string, data: any): void {
    this.broadcastToMatch(matchId, {
      type: 'goal',
      matchId,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Send card notification
   */
  sendCard(matchId: string, data: any): void {
    this.broadcastToMatch(matchId, {
      type: 'card',
      matchId,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Send odds update
   */
  sendOddsUpdate(matchId: string, data: any): void {
    this.broadcastToMatch(matchId, {
      type: 'odds_update',
      matchId,
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Broadcast live matches update to all clients (from polling)
   */
  broadcastLiveMatches(matches: any[], source: 'polling' | 'on_demand', sport?: string): void {
    this.broadcast({
      type: 'live_matches_update',
      matchId: 'bulk',
      data: { matches, sport },
      timestamp: new Date().toISOString(),
      source,
    });
  }

  /**
   * Broadcast scheduled matches update to all clients (from polling)
   */
  broadcastScheduledMatches(matches: any[], source: 'polling' | 'on_demand', sport?: string): void {
    this.broadcast({
      type: 'scheduled_matches_update',
      matchId: 'bulk',
      data: { matches, sport },
      timestamp: new Date().toISOString(),
      source,
    });
  }

  /**
   * Broadcast finished matches update to all clients (from polling)
   */
  broadcastFinishedMatches(matches: any[], source: 'polling' | 'on_demand', sport?: string): void {
    this.broadcast({
      type: 'finished_matches_update',
      matchId: 'bulk',
      data: { matches, sport },
      timestamp: new Date().toISOString(),
      source,
    });
  }

  /**
   * Broadcast team data update (for on-demand fetches)
   */
  broadcastTeamUpdate(teamId: string, data: any): void {
    this.broadcast({
      type: 'team_update',
      matchId: teamId,
      data,
      timestamp: new Date().toISOString(),
      source: 'on_demand',
    });
  }

  /**
   * Broadcast league data update (for on-demand fetches)
   */
  broadcastLeagueUpdate(leagueId: string, data: any): void {
    this.broadcast({
      type: 'league_update',
      matchId: leagueId,
      data,
      timestamp: new Date().toISOString(),
      source: 'on_demand',
    });
  }

  /**
   * Broadcast match details update (for on-demand fetches)
   */
  broadcastMatchDetailsUpdate(matchId: string, data: any): void {
    this.broadcast({
      type: 'match_details_update',
      matchId,
      data,
      timestamp: new Date().toISOString(),
      source: 'on_demand',
    });
  }

  /**
   * Get number of connected clients
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * Ping all clients to check connection health
   */
  pingClients(): void {
    this.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    });
  }

  /**
   * Close all connections and shut down server
   */
  shutdown(): void {
    logger.info('Shutting down WebSocket server');

    if (this.pingIntervalId) {
      clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }

    this.clients.forEach((client) => {
      client.close();
    });

    this.clients.clear();

    if (this.wss) {
      this.wss.close();
    }
  }
}

// Singleton instance
let websocketService: WebSocketService;

export function getWebSocketService(): WebSocketService {
  if (!websocketService) {
    websocketService = new WebSocketService();
  }
  return websocketService;
}

export default getWebSocketService;
