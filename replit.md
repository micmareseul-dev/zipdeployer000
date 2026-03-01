# WeGol - Sports Data Platform

## Overview
WeGol is a real-time sports data platform that aggregates live match data across multiple sports (soccer, tennis, basketball, hockey) from an external API. It features user authentication, WebSocket real-time updates, and a polling service for continuous data fetching.

## Architecture
- **Frontend**: React 19 + Vite + TypeScript with Tailwind CSS v4 and shadcn/ui components
- **Backend**: Express.js server with TypeScript
- **Database**: SQLite via better-sqlite3 with Drizzle ORM
- **Real-time**: WebSocket for live updates
- **Routing**: wouter (client-side)
- **State**: TanStack React Query

## Project Structure
```
client/          - React frontend (Vite SPA)
  src/
    components/  - UI components (shadcn/ui based)
    pages/       - Route pages
    hooks/       - Custom React hooks
    context/     - React context providers
    lib/         - Utility functions
server/          - Express backend
  config/        - Server configuration
  controllers/   - Route handlers
  db/            - Database schema and migrations (SQLite + Drizzle)
  middleware/    - Express middleware (auth, rate-limit, error handling)
  routes/        - API route definitions
  services/      - Business logic (polling, WebSocket, parsers)
  repositories/  - Data access layer
  types/         - TypeScript type definitions
shared/          - Shared types between client and server
data/            - SQLite database file (wegol.db)
```

## Development Setup
- **Dev command**: `npm run dev` runs Express server with Vite middleware mode on port 5000
- **Build**: `npm run build` compiles client (Vite) and server (esbuild)
- **Production**: `npm start` serves built assets via Express

## Key Configuration
- Server port defaults to PORT env var (5000 in Replit)
- External API configured via EXTERNAL_API_URL and EXTERNAL_API_KEY env vars
- JWT auth with SESSION_SECRET and JWT_SECRET
- Polling intervals configurable via environment variables

## Real-time Architecture
- **WebSocket**: Server uses `ws` library with `path: '/ws'` to avoid conflicts with Vite HMR. Server-side ping every 10s keeps connections alive.
- **HTTP Polling Fallback**: When WebSocket is disconnected (e.g., through Replit proxy), client automatically polls `/api/matches/live` every 5 seconds and full data every 30 seconds.
- **Red Card Caching**: Cards cached from live stats + on-demand from eventdata API. Cards appear in match list after next polling cycle (~30s).

## Important Rules
- **Standings tab parity**: LeagueDetails.tsx and TeamDetails.tsx standings tabs must be visually identical. The ONLY difference on TeamDetails is highlighting the current team row (`bg-blue-500/15`, bold name) and dimming non-team groups (`opacity-40`). When changing one, always change both.

## Recent Changes
- 2026-02-28: Fixed penalty score inflation bug — `detectPenaltyFromScores` and `detectPenaltyFromScoresLocal` removed gap-check (`!scores[pk-1]`) for periods 4/5 since soccer has max 3 regulation periods (1=1H, 2=2H, 3=ET), so period 4/5 is always penalties. Live matches (`parseLiveSoccerMatches`) now correct scores to RT values when PEN detected. `transformMatchDetailsFromApi` corrects homeScore/awayScore using cumulative period score (extraTimeScore || fullTimeScore) instead of summing incremental. `apiMatchToMatch` reordered: scores detection → correction → setMatchPenalty → persistent cache fallback. MatchDetails header uses backend-corrected scores directly. Cup aggregate + penalty on same line.
- 2026-02-28: Universal penalty detection across all soccer leagues. Shared helpers `parsePeriodScore()` and `detectPenaltyFromScores()` in parsers.ts used by both polling service and league fixtures controller. Penalty detection priority: explicit `pen`/`penalty` key → period 4/5 → `extra.penaltyScore` → persistent SQLite cache. Scores are cumulative; RT score = last regulation period (`'3'` if ET, else `'2'`, else `'1'`). Eventdata enrichment no longer restricted to cup leagues — triggers for any finished soccer match with undefined matchPhase and tied score. Persistent SQLite `match_penalties` table stores penalty + RT scores across restarts. `calcAggregate()` in PlayoffBracket determines winner by penalties when aggregate tied.
- 2026-02-28: Regional rounds ("Путь Регионов") now use explicit date-range + round-number filters instead of clustering. Round mapping: R0 Aug 1-15 = Раунд 1, R0 Aug 15-Sep 5 = Раунд 2, R0 Sep 5-20 = Раунд 3, round=10 = Раунд 4, round=11 = Раунд 5, round=12 = Раунд 6, round=122 = Стыковые матчи. Both LeagueDetails and TeamDetails use identical `roundDefs` array.
- 2026-02-28: Synced standings tab between LeagueDetails and TeamDetails — same subtab style (pill buttons), same column headers (И/В/Н/П/ЗМ/ПМ/О for groups, Ф/И/В/Н/П/ЗМ/ПМ/РМ/О for regular), same legends, same "Путь Регионов" section. TeamDetails adds team highlight and group dimming.
- 2026-02-28: Russian Cup (league 1268) "Путь Регионов" bracket added below main bracket in Плей-офф tab. Uses `regionalMode` prop on PlayoffBracket component. `buildRegionalPathQF()` filters round=3 matches with dates >= 2026-01-01 to identify regional QF matches (single-leg). SF/Final built from QF winners via `buildLaterRoundsFromPrev()`. Both LeagueDetails and TeamDetails show the regional bracket with "ПУТЬ РЕГИОНОВ" header. Main bracket unchanged (QF from group cross-pairings).
- 2026-02-28: Form dots now show cross-competition H2H form (not league-only). Fixed `String()` comparison in `transformTeamForm`, `transformTeamFormLocal`, and `transformH2H` to handle numeric vs string API ID mismatch. `computeTeamFormAllCompetitions` tracks `usedH2H` flag — returns `formComplete:false` until H2H cache is warm, forcing frontend retry (max 15 retries at 3s intervals). Initial load shows league-only form, upgrades to H2H cross-competition form after ~30s.
- 2026-02-28: Form dots (Ф column) in standings tables now populated from H2H API data. Backend `computeTeamFormAllCompetitions` returns `formComplete` flag; when false (H2H cache cold), fixtures endpoint returns `complete:false` and frontend polls every 3s until H2H data is warmed. MatchDetails now fetches form data for both tournament and non-tournament matches.
- 2026-02-28: Added group stage standings rendering to MatchDetails and LeagueDetails pages. Tournament leagues with multiple groups (AFC CL, Copa Libertadores) display separate group tables with orange headers, top-2 green highlighting, and match team highlighting. Falls back to flat standings for single-table leagues (UCL league phase).
- 2026-02-11: Fixed WebSocket reliability through Replit proxy. Added path-based WS filtering, server-side ping, and HTTP polling fallback for live data updates.
- 2026-02-10: Migrated to Replit environment. Integrated Vite as Express middleware in development mode for single-process serving on port 5000.
