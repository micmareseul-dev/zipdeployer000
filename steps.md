# Bug Report: zipdeployer-3 (New Version)

Comprehensive analysis comparing `~/Downloads/zipdeployer-3/` against `~/GolandProjects/zip_deployer/`.
All items below are confirmed bugs or regressions found in the new version.

**Last known stable commit:** `428079c` — "integrating replit version, critical bugs fixed"

**Theme of zipdeployer-3:** Tennis feature enhancement — live game points, serve indicators, player country flags, score correction, improved set parsing. Most changes are in `matches.controller.ts`, `parsers.ts`, `polling.service.ts`, `MatchRow.tsx`, `Sidebar.tsx`, and `MatchesContext.tsx`. All other files are identical.

---

## FILES WITH NO CHANGES (confirmed identical)

**Server:** `config/index.ts`, `api-client.service.ts`, `cache.service.ts`, `websocket.service.ts`, `leagues.controller.ts`, `teams.controller.ts`, `search.controller.ts`, `auth.controller.ts`, `favorites.controller.ts`, `settings.controller.ts`, all routes except `matches.routes.ts`, `db/schema.ts`, `db/index.ts`

**Client:** `MatchDetails.tsx`, `LeagueDetails.tsx`, `TeamDetails.tsx`, `TeamLogo.tsx`, `Header.tsx`, `Footer.tsx`, `BottomNav.tsx`, `DateStrip.tsx`, `MatchOfDay.tsx`, all context files except `MatchesContext.tsx`, all lib files (`api.ts`, `leaguePriority.ts`, `countryNames.ts`, `topClubs.ts`, `queryClient.ts`), `main.tsx`, `index.html`

**Config:** `package.json`, `vite.config.ts`, `tsconfig.json`, `Dockerfile`, `docker-compose.yml`

---

## NEW FILES IN zipdeployer-3

| File | Purpose | Verdict |
|------|---------|---------|
| `server/services/tennis-points.service.ts` | Polls eventdata API every 2s per live tennis match for game points + serving indicator. Enriches finished matches with incomplete scores. Score correction mode. | INTEGRATE — core tennis feature |
| `server/services/tennis-player-cache.ts` | SQLite-backed cache for tennis player country codes with in-memory + fallback tiers | INTEGRATE — clean implementation |
| `server/services/tennis-player-fallback.ts` | Static dictionary mapping ~1000 transliterated player names to country codes | INTEGRATE — necessary fallback data |
| `client/src/components/TennisGenderIcon.tsx` | SVG icons for men's/women's singles/doubles based on league name detection | INTEGRATE — clean UI component |
| `server/docs/tennis-scoring-rules.md` | Documentation for tennis scoring implementation and design decisions | INTEGRATE — good for maintainability |

---

## CRITICAL BUGS

### 1. ~~Client polls server every 2 seconds EVEN WHEN WebSocket is connected~~ — FIXED
- **Status:** FIXED — kept working polling behavior (WS connected: 60s full only; WS down: 5s live + 30s full). Added liveFetchingRef reentrancy guard and dedup helper.
- **File:** `client/src/context/MatchesContext.tsx`

### 2. ~~Circular dependency: service imports from controller~~ — FIXED
- **Status:** FIXED — moved `fixTennisScores()`, `calcTennisSetsWon()`, `calcFinishedTennisSetsWon()` to `server/services/parsers.ts`. Both controller and polling service now import from parsers.
- **File:** `server/services/parsers.ts`, `server/services/polling.service.ts`, `server/controllers/matches.controller.ts`

### 3. ~~Unauthenticated score correction endpoints~~ — FIXED
- **Status:** FIXED — added `authenticateToken` middleware to both POST correction routes.
- **File:** `server/routes/matches.routes.ts`

---

## MEDIUM BUGS

### 4. ~~Tennis points polling completely unaccounted in API rate limiter~~ — FIXED
- **Status:** FIXED — added tennis points polling estimate (15 avg live matches × 2s interval = 27,000 req/hr) and enrichment estimate (20 req/hr cached) to `validateApiRateLimits()`.
- **File:** `server/config/index.ts`

### 5. ~~`stopTennisPointsPolling()` missing from SIGINT handler~~ — FIXED
- **Status:** FIXED — added `stopTennisPointsPolling()` to both SIGTERM and SIGINT handlers.
- **File:** `server/index.ts`

### 6. ~~Sidebar favorites routes for basketball/hockey → 404~~ — FIXED
- **Status:** FIXED — avoided by not introducing broken basketball/hockey favorites paths. Sidebar only generates `/tennis/favorites` for tennis; basketball/hockey fall back to `/favorites` (soccer home favorites). No 404.
- **File:** `client/src/components/Sidebar.tsx`

### 7. ~~BottomNav inconsistency with tennis favorites~~ — FIXED
- **Status:** FIXED — made BottomNav sport-aware. Detects current sport prefix from URL (`/tennis`, `/basketball`, `/hockey`) and prefixes all tab hrefs accordingly.
- **File:** `client/src/components/BottomNav.tsx`

### 8. ~~`enrichFinishedTennisScores` adds unaccounted API calls per poll cycle~~ — FIXED
- **Status:** FIXED — added enrichment estimate (20 req/hr cached) to `validateApiRateLimits()` alongside tennis points polling. The `enrichmentCache` Map mitigates repeat calls.
- **File:** `server/config/index.ts`

### 9. ~~`TennisSet` type inconsistency between shared and client types~~ — FIXED
- **Status:** FIXED — aligned client type to use `number | null` matching shared types.
- **Files:** `shared/types/index.ts`, `client/src/types/index.ts`

### 10. ~~Tennis set scores may not render — data format mismatch~~ — FIXED
- **Status:** FIXED — MatchRow now falls back to `match.homeTeam.sets`/`match.awayTeam.sets` if `match.sets` is undefined.
- **File:** `client/src/components/MatchRow.tsx`

### 11. ~~MatchRow accesses non-existent `TennisSet` properties~~ — FIXED
- **Status:** FIXED — added `homeTiebreak?: number` and `awayTiebreak?: number` to TennisSet in both `shared/types/index.ts` and `client/src/types/index.ts`. Parsers also return these fields.
- **Files:** `shared/types/index.ts`, `client/src/types/index.ts`, `server/services/parsers.ts`

---

## LOW BUGS

### 12. ~~Tennis odds display replaced with non-functional "BET" button~~ — FIXED
- **Status:** FIXED — kept full odds display (P1, X, P2 with coefficients) for tennis matches instead of BET button.
- **File:** `client/src/components/MatchRow.tsx`

### 13. ~~`enrichmentCache` in tennis-points.service grows unbounded~~ — FIXED
- **Status:** FIXED — added `ENRICHMENT_CACHE_MAX = 5000` with FIFO eviction via `trimEnrichmentCache()` called after batch enrichment.
- **File:** `server/services/tennis-points.service.ts`

### 14. ~~Score correction wipes serving and eventdataScore data~~ — FIXED
- **Status:** FIXED — `applyCorrectionScore()` now copies `serving` and `eventdataScore` from the existing `pointsCache` entry into the corrected state.
- **File:** `server/services/tennis-points.service.ts`

### 15. ~~Tennis player fallback data quality issues~~ — FIXED
- **Status:** FIXED — removed duplicate entry with broken escaped apostrophe (Гранольерс), fixed mixed Cyrillic/Latin entries (Семен Панкин, Сюзан Ламенс, Натаниэль Ламмонс). Surname-only entries kept as intentional fallbacks with low false-match risk.
- **File:** `server/services/tennis-player-fallback.ts`

### 16. ~~Tennis player cache silently swallows errors~~ — FIXED
- **Status:** FIXED — added `logger.warn()` calls to both `setPlayerCc()` and `getPlayerCc()` catch blocks with player name context.
- **File:** `server/services/tennis-player-cache.ts`

---

## FEATURE REGRESSIONS

### 17. "Мои Игроки" (My Players) section removed from tennis sidebar
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** The working version's tennis sidebar had a "Мои Игроки" section allowing users to add/remove favorite players. The new version completely removes this section and replaces it with a hardcoded tournament category display.
- **Fix:** Restore the player favorites section in the tennis sidebar.

### 18. Tennis sidebar uses hardcoded static data instead of dynamic
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** The working version dynamically built tournament categories from `TENNIS_LEAGUES` data. The new version uses hardcoded `TENNIS_POPULAR` and `TENNIS_ALL_CATEGORIES` constants. New tournaments added to the database won't appear in the sidebar. Also, the new tournament links appear to be display-only with no functional click handlers for filtering.
- **Fix:** Restore dynamic tournament data sourcing, or ensure the hardcoded data is complete and click handlers work.

### 19. Tennis score display paradigm change
- **File:** `client/src/components/MatchRow.tsx`
- **Description:** The working version showed a centered scoreboard widget for tennis (matching the football layout style). The new version shows inline scores with a different visual paradigm. While this adds game points and serve indicators (good), it breaks visual consistency with other sports.
- **Fix:** Consider whether the new layout is the desired direction. If so, ensure it degrades gracefully when `gamePoints` or `serving` data is unavailable.

---

## DEPLOYMENT/CONFIG ISSUES

### 20. Unnecessary `postgresql-16` module in .replit
- **File:** `.replit` line 1
- **Description:** `modules = ["nodejs-20", "web", "postgresql-16"]` — the app uses SQLite, not PostgreSQL. This adds unnecessary dependency bloat and is misleading about the DB backend.
- **Fix:** Remove `"postgresql-16"` from the modules array.

### 21. `NODE_ENV` not set in .replit workflow
- **File:** `.replit` ~line 42
- **Description:** Dev workflow changed from `npm run dev` (which sets `NODE_ENV=development`) to `npx tsx watch server/index.ts` (no env set). Missing `NODE_ENV=development` could prevent Vite middleware from activating, breaking the dev server.
- **Fix:** Restore `args = "npm run dev"` or explicitly set `NODE_ENV=development` in the workflow command.

### 22. Port mapping removed from .replit
- **File:** `.replit`
- **Description:** The `[[ports]]` block mapping `localPort = 5001` to `externalPort = 3000` was removed. This may break direct backend access in Replit deployment.
- **Fix:** Restore the port mapping if direct backend access is needed.

### 23. Replit agent state files should be excluded
- **Files:** `.local/state/replit/agent/` (dozens of `.agent_state_*.bin` files, 1.2MB `filesystem_state.json`)
- **Description:** Replit Agent internal state dump containing a full snapshot of the project's source code. Never commit these.
- **Fix:** Add `.local/` to `.gitignore`.

---

## PRE-EXISTING ISSUES (from zipdeployer-2, still in working version)

These items were identified during zipdeployer-2 integration and are present in the current working version. They are NOT new in zipdeployer-3 (the affected files are identical between working and v3).

### P1. League priority: RPL now above EPL
- **File:** `client/src/lib/leaguePriority.ts`
- **Status:** Accepted during v2 integration. RPL priority 20, EPL 21. Hardcoded league IDs are brittle.

### P2. Dead code in leagues controller
- **File:** `server/controllers/leagues.controller.ts` ~lines 110-112
- **Status:** Empty conditional body, does nothing. Low priority cleanup.

### P3. `gb` country code uses "Англия" instead of ISO "Великобритания"
- **File:** `server/controllers/leagues.controller.ts` ~line 384
- **Status:** Intentional for football context. Technically incorrect for ISO `gb`.

### P4. Fixtures cached 24h instead of 1h
- **File:** `server/controllers/leagues.controller.ts` ~line 98
- **Status:** Stale fixture data could persist for a full day.

### P5. Dynamic imports inside loop
- **File:** `server/controllers/leagues.controller.ts` ~lines 464, 469
- **Status:** Works due to Node.js module caching but adds unnecessary `await` overhead.

---

## PERFORMANCE: Slow Detail Pages (MatchDetails / LeagueDetails / TeamDetails)

**Status:** Root causes identified and partially fixed. Remaining latency is external API.

### Root Cause Analysis

Detail pages that aren't cached are slow (7-20s) because the Bookies API itself has variable response times. `eventdata` (the critical-path call for MatchDetails) swings from 0.2s to 6s+ unpredictably, and `livedatasoccerstats` can take up to 50s.

Three self-inflicted problems were compounding the API's inherent slowness:

1. **Polling overlap** — `setInterval` fired every 2s for soccer/tennis regardless of whether the previous request finished. When the API was slow, 3+ polling requests stacked up on the same connection pool, starving user requests.
2. **`getOnce()` had 5s timeout + zero retries** — user-facing detail requests were *less* resilient than background polling. A single slow API response = instant failure.
3. **Shared connection pool** — polling and user requests shared one axios instance with Node.js's default ~5 concurrent sockets per host. Polling consumed all available connections.

### Fixes Applied

| Fix | File | Impact |
|-----|------|--------|
| In-flight polling guard | `polling.service.ts` | `inFlight` Set skips poll if previous fetch still running. **48% reduction in API calls.** |
| getOnce retry + longer timeout | `api-client.service.ts` | 1 retry (2 total attempts), 12s timeout. Requests that would have been 502s now succeed. |
| Separate connection pools | `api-client.service.ts` | `pollingClient` (6 sockets) + `userClient` (10 sockets) with dedicated HTTP agents. User requests no longer queue behind polling. |
| Request deduplication | `api-client.service.ts` + `matches.controller.ts` | `pendingRequests` Map (API-level) + `detailsFetchInProgress` Map (controller-level). Concurrent requests for the same match share one fetch. |
| Longer failure-cache TTL | `matches.controller.ts` | 60s → 300s when h2h fails — backs off from struggling API instead of hammering it. |

### Remaining: External API Latency (~7-18s cold cache)

The Bookies API is the bottleneck. Direct tests show `eventdata` takes 0.2-6s+ depending on API load.

#### Discovery: Hidden Waterfall in `fetchAndBuildMatchDetails`

`matches.controller.ts:485` fetches `eventdata` with `await` **before** the parallel batch starts:

```
Phase 1:  await eventdata                         (0.2-6s)  ← BLOCKS everything
Phase 2:  Promise.all([h2h, lineup, table])        (0.2-6s, max of three)
Total:    Phase 1 + Phase 2 = 0.4-12s minimum
```

The stated reason is "share with both pipelines" — but `getOnce()` already deduplicates concurrent requests for the same URL. The sequential prefetch is **redundant** and adds 0.2-6s to every cold-cache request.

#### Discovery: Tab-Based Data Dependencies

The default tab ("Матч") only needs `eventdata`. Everything else is tab-specific:

| Tab | Data needed | API call | When user sees it |
|-----|------------|----------|-------------------|
| **Матч** (default) | Events, scores, venue, referee | `eventdata` | Always — first thing shown |
| **Коэффициенты** | Odds | `/api/matches/:id/odds` | Already lazy-loaded on tab click |
| **H2H** | Head-to-head, form | `h2h` | Only if user clicks tab |
| **МАТАНАЛИЗ** | Odds + analysis | Same as Коэффициенты | Only if user clicks tab |
| **Составы** | Lineups | `lineupdata` / `squaddata` | Only if user clicks tab |
| **Таблица** | League standings | `tabledata` | Only if user clicks tab |

The current architecture fetches **all four API calls** before returning anything, even though the default view only needs one.

---

### Optimization Plan (Tiered by Impact × Effort)

#### TIER 1 — Quick Wins

**O1: Eliminate the eventdata waterfall**
- **What:** Remove the sequential `await apiClient.getOnce(eventdata)` at line 485. Fire all 4 API calls truly in parallel from the start. `getOnce()` dedup handles the shared `eventdata` need automatically.
- **Files:** `matches.controller.ts` (~line 482-486)
- **Impact:** Total time becomes `max(eventdata, h2h, lineup, table)` instead of `eventdata + max(h2h, lineup, table)`. Saves 0.2-6s per cold-cache request.
- **Effort:** ~20 lines changed. Near-zero risk.

**O2: Aggressive finished match caching (24h+)**
- **What:** Finished matches = static data that never changes. Bump `match:static` TTL from 1h to 24h+. Bump `match:events` from 5min to 24h for finished matches.
- **Files:** `matches.controller.ts` (cache TTL logic around line 635)
- **Impact:** Majority of detail page views are for finished matches. After first load by anyone, instant (30ms) for 24 hours.
- **Effort:** Trivial — two TTL values.

**O3: Stale-while-revalidate pattern**
- **What:** When cache expires, return stale data immediately AND trigger a background refresh. Add `staleTTL` parameter to cache service.
- **Files:** `cache.service.ts`, `matches.controller.ts`
- **Impact:** After first load, every subsequent load is instant even after TTL expiry.
- **Effort:** Low — cache service interface change + background refresh logic.

#### TIER 2 — Architectural Improvement (Highest Single Impact)

**O4: Lazy-load tab data (split the monolithic response)**
- **What:** Only fetch `eventdata` on the initial `/api/matches/:id/details` request. Create separate endpoints for supplementary data fetched on tab interaction:
  - `GET /api/matches/:id/h2h` → h2h + form (fetched when "H2H" tab clicked)
  - `GET /api/matches/:id/lineup` → lineups (fetched when "Составы" tab clicked)
  - `GET /api/matches/:id/table` → standings (fetched when "Таблица" tab clicked)
- **Files:** `matches.controller.ts` (new endpoints), `matches.routes.ts`, `MatchDetails.tsx` (per-tab fetching)
- **Impact:** Cold-cache initial load drops from 4+ parallel API calls (7-18s) to **1 API call for eventdata (0.2-6s)**.
- **Effort:** Medium.

#### TIER 3 — Targeted Pre-Warming

**O5: Pre-warm matches about to kick off**
- **What:** 15-30 minutes before scheduled → live transition, fetch `eventdata` into cache using the **polling client**.
- **Files:** `polling.service.ts`, `matches.controller.ts`
- **Impact:** The "match just started, everyone clicks at once" moment always has a warm cache.
- **Effort:** Low-medium.

**O6: Pre-warm live matches during polling cycles**
- **What:** Fetch details for currently live matches using the polling client every 60s.
- **Files:** `polling.service.ts`
- **Impact:** All live match details always cached.

**O7: Opportunistic WebSocket push**
- **What:** When any user triggers a detail fetch, broadcast `match_details_available: { matchId }` via WebSocket.
- **Files:** `websocket.service.ts`, `matches.controller.ts`, `MatchRow.tsx`
- **Impact:** Zero extra API calls — one user's fetch benefits all connected users.
- **Effort:** Low.

#### TIER 4 — Strategic Investments

**O8: SSE streaming response** — Push each API result as it completes. Time to first meaningful content = 0.2-1s.

**O9: SQLite persistent cache layer** — Survives server restarts. Reduces cold-start API pressure.

**O10: Service worker browser cache** — Repeat visits instant, even offline.

### Recommended Implementation Order

Combined effect of O1 + O2 + O3 + O4:

| Scenario | Current | After O1 | After O1+O4 | After O1+O2+O3+O4 |
|----------|---------|----------|-------------|---------------------|
| Cold cache (any match) | 7-18s | 4-12s | 0.2-6s | 0.2-6s |
| Warm cache (any match) | ~30ms | ~30ms | ~30ms | ~30ms |
| Expired cache (finished) | 7-18s | 4-12s | 0.2-6s | ~30ms (stale served) |
| Expired cache (live) | 7-18s | 4-12s | 0.2-6s | 0.2-6s |
| Tab click (h2h/lineup/table) | 0ms (prefetched) | 0ms | 0.2-6s (lazy) | 0.2-6s (lazy, or 30ms if SWR) |
| Server restart | All cold | All cold | All cold | Warm if O9 added |

### Thundering Herd: 1000 Users Hit an Uncached Match Simultaneously

#### What works (API dedup — 2 layers)

1. **Controller layer** (`detailsFetchInProgress` Map): Requests #2-1000 await the same promise.
2. **API client layer** (`pendingRequests` Map): `getOnce()` calls deduped by URL.

**Net result: 1000 users → 1 external API fetch.**

#### What breaks (connection/memory pressure)

| Problem | Detail |
|---------|--------|
| **1000 Express connections held open 7-18s** | Node.js holds 1000 req/res pairs (~10-20MB) |
| **No global connection cap** | Server accepts all connections unbounded |
| **No per-endpoint backpressure** | No waiter count limit per match |
| **Event loop burst on resolve** | 1000 `.then()` callbacks + JSON serialization simultaneously |

#### Mitigations to implement

**M1: Bounded waiter queue per match** — Limit to 100 waiters, return 503 + Retry-After. Low complexity.

**M2: Global active request cap** — Set `httpServer.maxConnections` or middleware threshold. Low complexity.

**M3: WebSocket push for details** — Clients subscribe via WS, server pushes result to all subscribers. Medium complexity.

**M4: Response caching at serialization level** — `JSON.stringify` once, send same buffer to all waiters. Low complexity.

---

## HARDCODED VALUES OF CONCERN

| Location | Value | Issue |
|----------|-------|-------|
| `matches.controller.ts` | Bookmaker priority list `['Bet365', '1XBet', ...]` | Should be configurable |
| `matches.controller.ts` | ~50 English-to-Russian event translation regexes | Should be data files |
| `matches.controller.ts` | Full Latin-to-Cyrillic transliteration map | Should be a library/data file |
| `BookmakerLogo.tsx` | 57 bookmaker domains + Google favicon URL | External dependency |
| `MatchRow.tsx` | `#e84545` hardcoded in 6+ inline styles | Should be CSS variable |
| `LiveNowWidget.tsx` | `#e84545` hardcoded in 3 inline styles | Should be CSS variable |
| `parsers.ts` | Hardcoded `countryNames` map (15 countries only) | Incomplete, should merge with existing maps |
| `leaguePriority.ts` | Hardcoded league ID map | Breaks if API changes IDs |
| `LeagueDetails.tsx` | Team logo URL always uses `/soccer/` segment | Broken for non-soccer |
| `MatchDetails.tsx` | `:07` appended to live minute display | Should be dynamic |
| `LeagueDetails.tsx` | Season defaults to `'2025/2026'` | Should be dynamic |
| `tennis-player-fallback.ts` | ~1000 hardcoded player→country mappings | Needs maintenance, mixed Cyrillic/Latin entries |

---

## GOOD CHANGES IN zipdeployer-3 TO INTEGRATE

### Server-Side (keep all)

1. **`parseTennisSets` rewritten** (`parsers.ts`) — Properly handles tiebreaks, null values for in-progress sets, match tiebreaks. Now exported. Major accuracy improvement.
2. **`isSetComplete()` function** (`parsers.ts`) — Proper tennis set completion logic (6+, 2-game lead, or 7-6). Exported for reuse.
3. **Live tennis set-won counting fix** (`parsers.ts`) — Only counts completed sets toward set score (was counting in-progress sets as won).
4. **Match-finished-by-score detection** (`parsers.ts`) — Detects when live matches are actually finished based on score patterns (champion tiebreak, doubles format).
5. **Country codes on tennis matches** (`parsers.ts`) — `homeCc`/`awayCc` fields added to all tennis match types.
6. **Tennis match deduplication** (`parsers.ts`) — `Set<string>` guard in live tennis parser.
7. **`fixTennisScores()` applied consistently** (`matches.controller.ts`) — Wraps `getMatches`, `getLiveMatches`, `getFinishedMatches`, `getMatchesByDate`, `getMatchesByDateOnDemand`.
8. **Live tennis point enrichment** (`matches.controller.ts`) — `getTennisGamePoints()` in `getLiveMatches` with forward-only score guards.
9. **Live match deduplication** (`matches.controller.ts`) — Dedup Set in `getLiveMatches` response.
10. **Tennis points polling service** (`tennis-points.service.ts`) — Game points, serve indicators, eventdata score enrichment.
11. **Finished tennis score enrichment** (`tennis-points.service.ts`) — Fixes incomplete "1-0" or "1-1" scores via eventdata API.
12. **Score correction mode** (`tennis-points.service.ts`) — Manual score overrides with 60s TTL. Needs auth.
13. **Tennis player country code cache** (`tennis-player-cache.ts`) — SQLite + memory + fallback dictionary. Persistent across restarts.
14. **Tennis score enrichment in polling** (`polling.service.ts`) — Enriches live and finished tennis broadcasts with points and corrected scores.

### Client-Side (keep all)

15. **Match deduplication across sport pages** (`Home.tsx`, `Tennis.tsx`, `Basketball.tsx`, `Hockey.tsx`) — `seenIds` Set prevents duplicate matches.
16. **`TennisGenderIcon` component** — SVG icons for men's/women's singles/doubles.
17. **`matchFingerprint` extended** (`MatchesContext.tsx`) — Includes `gamePoints` and `serving` for proper tennis re-render triggers.
18. **`transformMatch` tennis fields** (`MatchesContext.tsx`) — Passes `homeCc`, `awayCc`, `rawScore`, `sets`, `gamePoints`, `serving`, `playersCc`.
19. **`dedup` helper** (`MatchesContext.tsx`) — Defensive deduplication throughout match merging.
20. **`liveFetchingRef` reentrancy guard** (`MatchesContext.tsx`) — Prevents overlapping HTTP requests.
21. **Tennis favorites path** (`App.tsx`) — `/tennis/favorites` added to TENNIS_PATHS.
22. **Tennis types extended** (`shared/types/index.ts`, `client/src/types/index.ts`) — `gamePoints`, `serving`, `homeCc`, `awayCc`, `rawScore`, `homePlayersCc`, `awayPlayersCc` on Match; `TennisSet` type.
23. **MatchRow tennis live features** — Set scores, game points cell, serve indicators, country flags, flash animations (if performance is acceptable).

---

## GOOD CHANGES FROM PREVIOUS VERSIONS TO KEEP

1. **GoalSoundToggle** -- Score change detection with audio notification + match flash animation
2. **LeagueFlag** -- AFC-aware flag component with custom logo support
3. **Country name utilities** (`countryNames.ts`) -- Russian country name resolution + league name parsing
4. **BookmakerLogo** -- Favicon-based bookmaker logo rendering
5. **Structured match events** -- `scorer`, `assist`, `eventType` fields parsed on server, consumed on frontend
6. **Static leagues catalog** (`static-leagues.ts`) -- Fallback league data for sidebar
7. **Match round tracking** -- `round` field added to Match type
8. **Real odds API** -- `/api/matches/:id/odds` replaces hardcoded bookmaker data
9. **On-demand date fetching** -- `/api/matches/by-date/:date` endpoint
10. **WebSocket keepalive** -- Proper ping/pong with dead connection detection
11. **Vite HMR integration** -- Dev server with hot module replacement
12. **Russian transliteration** -- Names, venues, events translated to Russian
13. **Match de-duplication** -- `Set<string>` prevents duplicate match IDs in sport pages
14. **Status normalization** -- Case-insensitive status comparisons
15. **Extra time/penalty scores** -- Parsed from API and displayed correctly
16. **Red card display** -- Shown in MatchRow for live matches
17. **Live minute interpolation** -- `useLiveTimer` hook for client-side second-level clock
18. **State reset on match navigation** -- MatchDetails resets state when matchId changes
19. **MatchOfDay component** -- Dynamic "Match of the Day" widget
20. **Static-to-API league ID resolver** (`resolveLeagueId()`)
21. **Penalty goal labels** -- `isPenaltyGoal` detection with "пен" label
22. **Half-time counter fix** -- Corrected to `currentHalf = 2`
23. **Improved lineup rendering** -- Position detection, goalkeeper styling, empty row filtering
24. **Win probability bar** -- Calculated from odds data in MatchDetails
25. **Stat bar green/red coloring** -- Winner side green, loser side red
26. **Back button on detail pages** -- `window.history.back()` navigation
27. **Women/youth league detection** -- Pattern-based detection in `leaguePriority.ts`
28. **Enhanced league search** -- Polling cache search, Russian country matching, priority sort
29. **Date-based fixture calendar** -- "Предстоящие" / "Последние игры" in LeagueDetails
30. **League name translations** -- `LEAGUE_NAME_RU` dictionary

---

## INTEGRATION CHECKLIST

Priority order for integrating zipdeployer-3 changes:

- [ ] **Fix Critical #1 first:** Revert MatchesContext.tsx polling to working behavior (no 2s live poll when WS is connected)
- [ ] **Fix Critical #2:** Move `fixTennisScores`/`calcTennisSetsWon`/`calcFinishedTennisSetsWon` from controller to parsers or utils to break circular dependency
- [ ] **Fix Critical #3:** Add `authenticateToken` to correction routes
- [ ] Copy new files: `tennis-points.service.ts`, `tennis-player-cache.ts`, `tennis-player-fallback.ts`, `TennisGenderIcon.tsx`
- [ ] Apply `parsers.ts` changes (tennis parsing improvements)
- [ ] Apply `matches.controller.ts` changes (fixTennisScores, enrichment, correction endpoints)
- [ ] Apply `polling.service.ts` changes (tennis enrichment in broadcasts)
- [ ] Apply `server/index.ts` changes (start/stop tennis points polling) — fix SIGINT handler too
- [ ] Apply `MatchesContext.tsx` changes (transform, dedup, fingerprint) — but NOT the polling regression
- [ ] Apply `shared/types/index.ts` and `client/src/types/index.ts` changes — fix TennisSet inconsistency
- [ ] Apply `App.tsx` changes (tennis favorites path)
- [ ] Apply `MatchRow.tsx` changes — review tennis layout, restore odds display, fix type issues
- [ ] Apply `Sidebar.tsx` changes — fix favorites routes, restore My Players
- [ ] Apply sport page changes (Home, Tennis, Basketball, Hockey dedup)
- [ ] Update rate limit validator to account for tennis points polling
- [ ] Add `.local/` to `.gitignore`
- [ ] Do NOT apply `.replit` changes (they regress NODE_ENV, ports, add unnecessary PostgreSQL)

---
---

# Bug Report: zipdeployer-5 (New Version)

Comprehensive analysis comparing `~/Downloads/zipdeployer-5/` against `~/GolandProjects/zip_deployer/`.
All items below are confirmed bugs, regressions, or improvements found in the new version.

**Last known stable commit:** `5e0d1cf` — "tennis live polling fix NOT final, NOT safe"

**Theme of zipdeployer-5:** Major feature expansion — match phase detection (HT/FT/AET/PEN), added time display, penalty scores, odds overhaul with outlier filtering, team venue/manager/standings, league fixture optimization (60 API calls → 2), search improvements, odds prefetch, merge-on-update resilience. Rebranding from "wegol" to "MYGOL". Tennis polling intentionally disabled for soccer-only launch. Developer did NOT use git.

**NOTE on tennis:** Tennis polling removal is intentional — employer decided to focus on soccer-only for initial launch. However, tennis config should be **commented out, not deleted**, so development can resume later. All tennis-related code (services, types, UI components) must remain intact.

---

## FILES WITH NO CHANGES (confirmed identical)

**Root config:** `package.json`, `tsconfig.json`, `vite.config.ts`, `drizzle.config.ts`, `components.json`, `postcss.config.js`, `docker-compose.yml`, `Dockerfile`, `vite-plugin-meta-images.ts`

**Server (unchanged):** `api-client.service.ts`, `cache.service.ts`, `websocket.service.ts`, `auth.controller.ts`, `favorites.controller.ts`, `settings.controller.ts`, all routes, all middleware, `db/schema.ts`, `db/index.ts`, all repositories, `utils/*`, `tennis-points.service.ts`, `tennis-player-cache.ts`, `tennis-player-fallback.ts`

**Client (unchanged):** `App.tsx`, `main.tsx`, `index.css`, `Footer.tsx`, `BottomNav.tsx`, `TeamLogo.tsx`, `LeagueFlag.tsx`, `BookmakerLogo.tsx`, `TennisGenderIcon.tsx`, `GoalSoundToggle.tsx`, `AgeGate.tsx`, `CookieConsentBanner.tsx`, `DateStrip.tsx`, `AdminParser.tsx`, `not-found.tsx`, `Live.tsx`, `SettingsContext.tsx`, `AuthContext.tsx`, `LeaguesContext.tsx`, `SportTransitionContext.tsx`, `useWebSocket.ts`, `useScrollPosition.ts`, `use-mobile.tsx`, `use-toast.ts`, all `lib/*` files, all `ui/*` components

---

## NEW FILES IN zipdeployer-5

| File | Purpose | Verdict |
|------|---------|---------|
| `client/src/components/OddsToggle.tsx` | Standalone circular toggle button for odds visibility. Uses `useSettings()`. Replaces the inline Switch in Header. Clean component with `data-testid` and `title` accessibility. | INTEGRATE — good extraction |

---

## CRITICAL BUGS

### 1. MatchesContext — stale data accumulation (sport merge removed)
- **File:** `client/src/context/MatchesContext.tsx`
- **Description:** Sport-based merge (`guardedMerge` → `mergeMatchesBySport`) replaced with global `mergeById`. The old approach replaced all matches for an incoming sport while preserving other sports. The new `mergeById` **never removes stale matches** — cancelled/postponed matches persist indefinitely. If a match moves from scheduled to live, the old scheduled entry remains because `mergeById` only adds or overwrites by ID, never prunes by sport.
- **Fix:** Restore `guardedMerge` for `scheduled_matches_update` and `finished_matches_update` WS handlers. Keep the `mergeById` only as a supplementary helper where appropriate. Alternatively, add a staleness-pruning mechanism that removes matches of the incoming sport not present in the batch.

### 2. DateSelector props breaking change (6 pages broken)
- **File:** `client/src/components/DateSelector.tsx`
- **Description:** `showDesktop` and `showMobile` props removed from the interface. These props are actively used in 6 page files (`Home.tsx`, `Finished.tsx`, `Schedule.tsx`, `Tennis.tsx`, `Hockey.tsx`, `Basketball.tsx`) that pass `showMobile={false}` or `showDesktop={false}` to render separate desktop/mobile selectors in different DOM locations. The new version collapses both into a single unified layout — pages that rendered two `<DateSelector>` instances will now render two identical selectors. Desktop popover calendar completely removed. 7-day range reduced to 4 days.
- **Fix:** Either restore `showDesktop`/`showMobile` props, or update all 6 consuming pages to use the new unified layout (the pages in zipdeployer-5 already do this — check if the new page layouts are acceptable). The popover calendar loss and 4-day range should be evaluated as a design decision.

### 3. Favorites routing mismatch (3 sport pages broken)
- **Files:** `client/src/components/NavigationFilters.tsx`, `pages/Hockey.tsx`, `pages/Basketball.tsx`, `pages/Tennis.tsx`
- **Description:** NavigationFilters creates per-sport favorites paths (`/tennis/favorites`, `/basketball/favorites`, `/hockey/favorites`), but the page components check `location === '/favorites'` (exact match, not sport-specific). Clicking the favorites tab on non-soccer sport pages navigates to a URL that does NOT trigger the favorites view.
- **Fix:** Update the `isFavoritesPage` check in Hockey/Basketball/Tennis pages to use `location.endsWith('/favorites')` or match the sport-specific path.

---

## MEDIUM BUGS

### 4. Sidebar search hardcodes "Футбол" label
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** Search results display `<span>Футбол</span>` for all results regardless of current sport page. The `currentSport` variable is correctly computed from the URL but never used for the display label. Basketball/hockey/tennis search results incorrectly show "Футбол".
- **Fix:** Replace hardcoded "Футбол" with a sport label derived from `currentSport`.

### 5. API ID `'72'` collision in static leagues
- **File:** `server/data/static-leagues.ts`
- **Description:** `static_de_2` (Bundesliga 2) and `static_gb_4` (likely EFL League 2) both map to API ID `'72'`. One of these is wrong. Also, `static_no_1` (Norway Eliteserien) lost its API mapping entirely (was `'880'` which was incorrectly shared with England Championship — bug fixed, but no correct ID assigned). `static_fr_3` (Coupe de France) also lost its mapping `'103'`.
- **Fix:** Find the correct API IDs for `static_de_2` and `static_gb_4`. Assign correct API IDs for `static_no_1` and `static_fr_3`.

### 6. `transformTopPlayers` hardcodes `soccer` in team logo URLs
- **File:** `server/controllers/leagues.controller.ts` ~line 253
- **Description:** The function accepts a `sport` parameter but uses hardcoded `soccer` in the logo URL: `` `https://bookiesapi.com/api/team_img/soccer/${p.team.id}.png` ``. Basketball/hockey league top player logos will show broken images.
- **Fix:** Replace `soccer` with the `sport` parameter.

### 7. Team standings logo URLs hardcode `soccer`
- **File:** `server/controllers/teams.controller.ts`
- **Description:** Same issue as #6 — standings team logo URLs use hardcoded `soccer` path regardless of actual sport.
- **Fix:** Pass and use the correct sport parameter.

### 8. Pinned leagues feature partially broken
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** Users can pin leagues via search results (`Pin` icon still exists), but pinned leagues are never displayed in the sidebar competitions section. The old version showed pinned leagues at the top of the competitions list. The new version only shows the hardcoded `TOP_COMPETITIONS` array.
- **Fix:** Restore the pinned leagues section above `TOP_COMPETITIONS` in the sidebar, or integrate pins into the new "Популярное" section.

### 9. LeagueDetails — potential silent fixture failure
- **File:** `client/src/pages/LeagueDetails.tsx`
- **Description:** New code fetches from `/api/leagues/${id}/fixtures` — a separate endpoint. If the backend doesn't expose this route, fixtures silently fail (`console.error` only, no user-visible error). Also `dataComplete` is never set to `true` from the initial fetch, which may cause a perpetual loading indicator even when all data is available.
- **Fix:** Verify the backend exposes `/api/leagues/${id}/fixtures`. Add user-visible error state for fixture fetch failures. Set `dataComplete` from initial fetch when `json.complete` is truthy.

---

## LOW BUGS

### 10. Dead code in Sidebar
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** `favoritesPath` variable is computed but never used.
- **Fix:** Remove or use it.

### 11. `recentMatches` no longer capped
- **File:** `server/controllers/teams.controller.ts`
- **Description:** Was `recentMatches.slice(0, 10)`, now passes all matches. Could return very large payloads for teams with many cached matches.
- **Fix:** Re-add a reasonable cap (e.g., 20-30) or paginate.

### 12. Brand rename inconsistent casing
- **Files:** `Header.tsx`, `WelcomeModal.tsx`, privacy text
- **Description:** Three different casings: "MYGOL" in Header, "mygol" in WelcomeModal, "MyGol" in privacy text.
- **Fix:** Standardize on one casing across all files.

### 13. `LeagueFlag` replaced with raw `flagcdn.com` img
- **File:** `client/src/pages/Home.tsx`
- **Description:** League headers replaced `LeagueFlag` component (which had fallback logic) with a raw `<img>` from `flagcdn.com`. If CDN is unreachable, flag disappears silently via `onError`.
- **Fix:** Use `LeagueFlag` component instead, or add fallback rendering.

### 14. Clearbit dependency for bookmaker logos
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** Bookmaker logos now fetched from `logo.clearbit.com` external service. If this service is down or rate-limited, logos fail silently. Module-level `logoErrorCache` prevents re-fetching broken URLs per page session.
- **Fix:** Acceptable with the error cache, but consider a local fallback (existing `BookmakerLogo.tsx` component uses Google favicons).

---

## FEATURE REGRESSIONS

### 15. LiveNowWidget "show all matches" navigation removed
- **File:** `client/src/components/LiveNowWidget.tsx`
- **Description:** The "Показать все матчи" footer button linking to the full live page was completely removed. Users have no way to navigate from the sidebar live widget to the full live matches view.
- **Fix:** Restore the navigation button. The new sorting (league priority) and favorites mixing are improvements worth keeping.

### 16. Sidebar favorites link removed
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** The prominent favorites section with star icon and count badge at the top of the sidebar was completely removed. This was the primary entry point to the favorites page from the sidebar. The new NavigationFilters favorites tab partially compensates, but the sidebar was a key navigation element.
- **Fix:** Restore or add a compact favorites link in the sidebar.

### 17. No "add team" affordance in sidebar
- **File:** `client/src/components/Sidebar.tsx`
- **Description:** "Добавить команду" button and empty state removed. New users have no discoverable way to add favorite teams from the sidebar unless they find the inline search.
- **Fix:** Add an empty-state prompt or a compact "+" button near the "Мои Команды" section header.

### 18. Pin button removed from LeagueDetails header
- **File:** `client/src/pages/LeagueDetails.tsx`
- **Description:** Users can no longer pin/unpin leagues from the league detail page. Season dates also removed from header.
- **Fix:** Restore pin button in the new compact header.

### 19. Star/favorite buttons removed from MatchDetails
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** Quick-favorite star buttons for home/away teams removed from match detail page.
- **Fix:** Restore star buttons in the redesigned header.

### 20. NavigationFilters visual design regression
- **File:** `client/src/components/NavigationFilters.tsx`
- **Description:** Color-coded pill buttons (red=LIVE, blue=ALL, green=SCHEDULE/FINISHED) replaced with uniform emerald underline tabs. Loss of instant visual identification by tab type. Labels changed from UPPERCASE to Title Case.
- **Fix:** Design decision — evaluate whether the new style is acceptable or restore color coding.

### 21. Odds sorting capability removed from MatchDetails
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** Old version had sortable columns (by bookmaker, by value) in odds tables. New collapsible design shows best-first with expand, but no user-controlled sorting.
- **Fix:** Design decision — the new best-first UX may be superior for most users. Consider adding sort as an option within expanded sections.

### 22. Asian handicap lines filtered out
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** Lines with .25 or .75 fractions (Asian handicaps) are explicitly excluded. Some users may want this data.
- **Fix:** Design decision — evaluate whether to filter or show with a toggle.

---

## DEPLOYMENT/CONFIG ISSUES

### 23. Tennis polling should be commented out, not deleted
- **Files:** `server/config/index.ts`, `server/index.ts`, `server/services/polling.service.ts`
- **Description:** All 3 tennis polling endpoints (live/scheduled/finished) were **deleted** from config. `startTennisPointsPolling()` call removed from server startup. Tennis extended date polling removed from `EXTENDED_POLL_CONFIGS`. While tennis is intentionally disabled for soccer-only launch, the config should be **commented out** with a note, not deleted. This preserves the ability to re-enable tennis quickly.
- **Fix:** Restore the tennis config entries but comment them out with `// TODO: Re-enable for multi-sport launch`. Same for `startTennisPointsPolling()` call and `EXTENDED_POLL_CONFIGS` tennis entries.

### 24. Brand rename needs authorization
- **Files:** `Header.tsx`, `WelcomeModal.tsx`, all sport page descriptions
- **Description:** App rebranded from "wegol" to "MYGOL" with a completely new logo SVG. This is a significant identity change.
- **Status:** Verify with employer whether the rebrand is authorized. If so, fix the casing inconsistency (#12).

---

## GOOD CHANGES IN zipdeployer-5 TO INTEGRATE

### Server-Side

1. **`detectSoccerPhase()` function** (`parsers.ts`) — Detects match phase (1H/2H/HT/FT/AET/PEN) from timer fields, `time_status`, scores, `extra.status`. Adds `matchPhase`, `addedTime`, `penaltyScore` to live matches and stats. Proper fallback chains. HIGH value.
2. **Fixture fetch optimization** (`leagues.controller.ts`) — Rewrites `fetchFullSeasonFixtures()` from day-by-day scanning (~60 API calls) to league-specific endpoint (exactly 2 API calls per league). Adds partial result streaming while fetch is in progress. HIGH value.
3. **Merge-on-update resilience** (`polling.service.ts`) — Scheduled/finished cache updates now merge by match ID instead of full overwrite. Empty API responses no longer wipe existing cache. Prevents data loss during API outages. HIGH value.
4. **Home/away team name disambiguation** (`matches.controller.ts`) — `extractEnglishTeamNamesFromEvents()` now uses word-level similarity matching to correctly assign event team names to home/away positions. HIGH value.
5. **"Today" fast path** (`matches.controller.ts`) — When requesting today's date, returns data directly from polling caches instead of making on-demand API calls. MEDIUM value.
6. **Pre-match odds fallback** (`matches.controller.ts`) — When live odds API returns empty, falls back to cached pre-match odds (24h TTL). MEDIUM value.
7. **Pre-match lineup TTL optimization** (`matches.controller.ts`) — Matches starting within 1 hour use 5-minute TTL for lineups (faster pickup when published). MEDIUM value.
8. **Additional match stats** (`matches.controller.ts`, `parsers.ts`) — `offsides`, `fouls`, `goalAttempts`, `saves` in both static and live data. MEDIUM value.
9. **Team venue, manager, standings** (`teams.controller.ts`) — New `fetchTeamVenueAndManager()` and `fetchTeamStandings()`. Enriches team detail response. Cached appropriately (24h/1h). HIGH value.
10. **Expanded team search** (`search.controller.ts`) — Scans all polling caches (live/scheduled/finished/extended for all sports) to build teams on the fly. Word-start matching. Sport filter. Improved sorting. HIGH value.
11. **`STATIC_TO_API_ID` centralized** (`data/static-leagues.ts`) — Moved from search controller to shared location. DRY improvement. LOW value.
12. **Multi-sport league support** (`leagues.controller.ts`) — `detectLeagueSport()`, `getLeagueMatches()` scans all sports. Partial results with `complete: false`. MEDIUM value.
13. **Scan mode** (`polling.service.ts`) — Reduces polling frequency during low-traffic periods. Cost management tool. MEDIUM value.
14. **Odds prefetch for top leagues** (`polling.service.ts`) — `prefetchTopLeagueOdds()` pre-fetches odds for 22 top leagues every 15 minutes. MEDIUM value.
15. **Team enrichment from standings** (`polling.service.ts`) — `mergeTeamsFromStandings()` enriches `data:teams` cache during prefetch. MEDIUM value.
16. **`parseBookiesOdds` exported** (`matches.controller.ts`) — Allows reuse in polling service. LOW value.

### Client-Side

17. **`formatSoccerTime()` helper** (`MatchRow.tsx`) — Centralizes match phase display: HT→"Перерыв", BET→"Перерыв", PEN→"ПЕН", FT→"Завершён", AET→"Завершён (д.в.)", added time formatting. Full Russian localization. HIGH value.
18. **Penalty score display** (`MatchRow.tsx`) — Shows "пен X:Y" below main score during penalty shootouts. Requires `penaltyScore` from parsers. HIGH value.
19. **Match phase in timer** (`MatchRow.tsx`) — `useLiveTimer` extended with `matchPhase` and `addedTime`. Timer stops during HT/BET/PEN/FT/AET phases. MEDIUM value.
20. **MatchOfDay phase display** (`MatchOfDay.tsx`) — Shows "Перерыв", "ПЕН", added time. Backward-compatible. LOW value.
21. **Odds outlier filtering** (`MatchDetails.tsx`) — `filterOddsOutliers` and `getBestFilteredOdds` filter bookmakers deviating >15% from median. Prevents rogue data from skewing probability calculations. HIGH value.
22. **Odds retry button** (`MatchDetails.tsx`) — User-visible retry on odds fetch failure. MEDIUM value.
23. **League breadcrumb in MatchDetails** (`MatchDetails.tsx`) — Back button + country flag + league name header. MEDIUM value.
24. **Enhanced match stats from liveData** (`MatchDetails.tsx`) — Possession, corners, offsides, fouls, goal attempts, saves. MEDIUM value.
25. **SVG jersey icons in lineups** (`MatchDetails.tsx`) — Visual polish with captain/GK color variants and country flags. LOW value.
26. **Bookmaker-informed probability** (`MatchDetails.tsx`) — Total probability calculations try actual bookmaker data per line before falling back to Poisson. MEDIUM value.
27. **OddsToggle component** (`OddsToggle.tsx`) — Clean extracted component, now on all sport pages. LOW value.
28. **Round-based league view** (`LeagueDetails.tsx`) — Matches grouped by round with current round detection, postponed match handling. MEDIUM value.
29. **Status-priority deduplication** (`LeagueDetails.tsx`) — LIVE > FINISHED > SCHEDULED when the same match appears with multiple statuses. MEDIUM value.
30. **Extensive Russian translations** (`LeagueDetails.tsx`) — League names, stage parts (Clausura, Apertura, Playoffs, etc.), compound name handling. MEDIUM value.
31. **Team detail tabs** (`TeamDetails.tsx`) — New calendar, standings table tabs. Manager/venue info cards. 60+ stadium and 100+ city translations. HIGH value.
32. **Pinned league ordering fix** (`Home.tsx`) — Pinned leagues respect insertion order. `pinnedLeagues` added to `useMemo` dependencies (was a bug fix). MEDIUM value.
33. **NavigationFilters favorites tab** (`NavigationFilters.tsx`) — Per-sport favorites pages accessible from nav bar. `endsWith('/favorites')` routing fix. MEDIUM value (but has routing bug #3).
34. **Sidebar unified inline search** (`Sidebar.tsx`) — Single search input with tabs replacing two modal dialogs. Sport-aware search API parameter. Click-outside handler. MEDIUM value (but has bugs #4, #8).
35. **League priority sorting in LiveNowWidget** (`LiveNowWidget.tsx`) — Top leagues shown first. Favorites + non-favorites mixed (favorites first, then fill). MEDIUM value.
36. **Favorites prepend order** (`FavoritesContext.tsx`) — Newly favorited leagues appear at top, not bottom. LOW value.
37. **New shared types** (`shared/types/index.ts`, `client/src/types/index.ts`) — `matchPhase`, `addedTime`, `penaltyScore` on Match. `TeamManager`, `TeamStandingRow`. `teamLogoUrl` on `LeagueTableRow`. `homeTeamId`/`awayTeamId`/`sport` on `H2HMatch`. All additive, no breaks. LOW value.
38. **NavigationFilters visible on mobile** (all sport pages) — Removed `hidden md:block` / `hidden lg:block`. Unified DateSelector layout. LOW value.
39. **`data-testid` attributes** (multiple components) — Testing support added to DateSelector, NavigationFilters, MatchDetails, OddsToggle. LOW value.

---

## INTEGRATION CHECKLIST

Priority order for integrating zipdeployer-5 changes:

**Phase 0: Pre-integration prep**
- [ ] Verify with employer: is the "wegol" → "MYGOL" rebrand authorized?
- [ ] Verify with employer: is the 4-day DateSelector (replacing 7-day + popover) the desired UX?
- [ ] Find correct API IDs for `static_no_1` (Norway Eliteserien) and `static_fr_3` (Coupe de France)
- [ ] Find correct API ID for `static_de_2` vs `static_gb_4` (both mapped to `'72'`)

**Phase 1: Fix critical bugs in the new code before integrating**
- [ ] **Fix Critical #1:** Restore sport-based merge in `MatchesContext.tsx` for scheduled/finished WS handlers. Keep the new `matchPhase`/`addedTime`/`penaltyScore` passthrough and fingerprinting.
- [ ] **Fix Critical #2:** Either restore `showDesktop`/`showMobile` props in DateSelector, or adopt the new unified layout in all 6 consuming pages (the new pages already do this — verify the layout is acceptable).
- [ ] **Fix Critical #3:** Fix `isFavoritesPage` check in Hockey/Basketball/Tennis pages to use `location.endsWith('/favorites')` matching the NavigationFilters paths.

**Phase 2: Apply server-side improvements (low risk, high value)**
- [ ] Apply `parsers.ts` changes — `detectSoccerPhase()`, new stats fields
- [ ] Apply `matches.controller.ts` changes — today fast path, odds fallback, lineup TTL, team name disambiguation, additional stats, `parseBookiesOdds` export
- [ ] Apply `leagues.controller.ts` changes — fixture optimization, multi-sport support, partial results. Fix `transformTopPlayers` hardcoded `soccer` bug (#6).
- [ ] Apply `teams.controller.ts` changes — venue/manager/standings. Fix hardcoded `soccer` logo bug (#7). Re-add `recentMatches` cap (#11).
- [ ] Apply `search.controller.ts` changes — expanded team search, word-start matching, sport filter
- [ ] Apply `data/static-leagues.ts` changes — centralized `STATIC_TO_API_ID`. Fix `'72'` collision (#5). Restore missing mappings.
- [ ] Apply `polling.service.ts` changes — merge-on-update, scan mode, odds prefetch, team enrichment. **Comment out** (not delete) tennis removal from `EXTENDED_POLL_CONFIGS` (#23).
- [ ] Apply `server/config/index.ts` changes — **comment out** tennis polling endpoints with TODO note (#23).
- [ ] Apply `server/index.ts` changes — **comment out** `startTennisPointsPolling()` call (#23).

**Phase 3: Apply shared type changes (prerequisite for client changes)**
- [ ] Apply `shared/types/index.ts` changes — all additive, safe to merge
- [ ] Apply `client/src/types/index.ts` changes — all additive, safe to merge

**Phase 4: Apply client-side improvements**
- [ ] Apply `MatchRow.tsx` changes — `formatSoccerTime()`, penalty score, timer phase handling. Keep existing Russian labels.
- [ ] Apply `MatchOfDay.tsx` changes — match phase display
- [ ] Apply `MatchDetails.tsx` changes — odds overhaul, outlier filtering, enhanced stats, jersey icons, breadcrumb. **Restore** star/favorite buttons (#19). Evaluate Asian line filtering (#22).
- [ ] Apply `LeagueDetails.tsx` changes — round-based view, translations, dedup. **Restore** pin button (#18). Fix `dataComplete` from initial fetch (#9).
- [ ] Apply `TeamDetails.tsx` changes — new tabs, translations, manager/venue
- [ ] Apply `Home.tsx` changes — pinned league ordering, `useMemo` fix. Evaluate `LeagueFlag` vs `flagcdn.com` (#13).
- [ ] Apply `NavigationFilters.tsx` changes — favorites tab, `endsWith` routing fix, mobile visibility. Evaluate visual style (#20).
- [ ] Apply `Sidebar.tsx` changes — unified search, sport-aware API. Fix hardcoded "Футбол" (#4). **Restore** pinned leagues section (#8). **Restore** favorites link (#16). **Add** empty state for teams (#17).
- [ ] Apply `LiveNowWidget.tsx` changes — league priority sorting, favorites mixing. **Restore** "Показать все матчи" button (#15).
- [ ] Apply `FavoritesContext.tsx` change — prepend order
- [ ] Apply `OddsToggle.tsx` — new component, integrate into sport pages
- [ ] Apply sport page changes — unified layout, OddsToggle, NavigationFilters on mobile

**Phase 5: Cleanup**
- [ ] Fix brand casing consistency (#12) — once rebrand is confirmed
- [ ] Remove dead `favoritesPath` from Sidebar (#10)
- [ ] Verify `/api/leagues/${id}/fixtures` endpoint exists on backend (#9)
- [ ] Test all sport pages for DateSelector rendering
- [ ] Test favorites navigation on all sport pages
- [ ] Test sidebar search on basketball/hockey/tennis pages (sport label)

---
---

# Bug Report: zipdeployer-7 (New Version)

Comprehensive analysis comparing `~/Downloads/zipdeployer-7/` against `~/GolandProjects/zip_deployer/`.
All items below are confirmed bugs, regressions, or improvements found in the new version.

**Last known stable commit:** `6f20f82` — "chore: remove _new_version staging directory"

**Theme of zipdeployer-7:** Penalty shootout (PEN) support end-to-end — SQLite-persisted PEN tracking in parsers, PEN score overlay in controller, PEN state preservation in polling, PEN display in MatchRow/MatchDetails. Also: playoff bracket component, team detail rewrite with form/league-selector/squad-redesign, GB subdivision flags, Russian tournament name translations, lineup player enrichment from squad data, event-lineup reconciliation for goal side detection. Developer did NOT use git.

---

## FILES WITH NO CHANGES (confirmed identical)

**Root config:** `package.json`, `tsconfig.json`, `vite.config.ts`, `drizzle.config.ts`, `components.json`, `postcss.config.js`, `docker-compose.yml`, `Dockerfile`, `vite-plugin-meta-images.ts`

**Server (unchanged):** `config/index.ts`, `api-client.service.ts`, `cache.service.ts`, `websocket.service.ts`, `auth.controller.ts`, `favorites.controller.ts`, `settings.controller.ts`, `search.controller.ts`, all routes, all middleware, `db/schema.ts`, `db/index.ts`, all repositories, `utils/*`, `tennis-points.service.ts`, `tennis-player-cache.ts`, `tennis-player-fallback.ts`

**Client (unchanged):** `App.tsx`, `main.tsx`, `index.css`, `Footer.tsx`, `BottomNav.tsx`, `Header.tsx`, `TeamLogo.tsx`, `BookmakerLogo.tsx`, `TennisGenderIcon.tsx`, `GoalSoundToggle.tsx`, `AgeGate.tsx`, `CookieConsentBanner.tsx`, `DateStrip.tsx`, `DateSelector.tsx`, `NavigationFilters.tsx`, `AdminParser.tsx`, `WelcomeModal.tsx`, `LiveNowWidget.tsx`, `MatchOfDay.tsx`, `OddsToggle.tsx`, `not-found.tsx`, `Live.tsx`, `SettingsContext.tsx`, `AuthContext.tsx`, `FavoritesContext.tsx`, `LeaguesContext.tsx`, `SportTransitionContext.tsx`, `useWebSocket.ts`, `useScrollPosition.ts`, `use-mobile.tsx`, `use-toast.ts`, all `lib/*` files (except `countryNames.ts`), all `ui/*` components

---

## NEW FILES IN zipdeployer-7

| File | Purpose | Verdict |
|------|---------|---------|
| `client/src/components/PlayoffBracket.tsx` | ~1227-line UEFA playoff bracket visualization. Supports UCL/UEL/UECL bracket formats with qualifying playoffs, R16, QF, SF, finals. Fetches match/fixture data, builds bracket structures, renders interactive cards with logos, scores, SVG connectors. | INTEGRATE — solid implementation, but has hardcoded season dates and league IDs that need maintenance |
| `.local/state/replit/agent/` | 70+ `.agent_state_*.bin` files + `filesystem_state.json` + `progress_tracker.md`. Replit Agent internal state dump. | DO NOT INTEGRATE — add `.local/` to `.gitignore` |
| `.config/` | Empty directory, Replit artifact. | IGNORE |

---

## CRITICAL BUGS

### 1. `getMatchPenalty()` function called but not defined — runtime crash
- **File:** `server/services/parsers.ts` ~line 613
- **Description:** The finished match parser calls `getMatchPenalty(game.game_id)` but this function does not exist. The file defines `getMatchPenaltyPersistent` (line 69) and `setMatchPenalty` (line 54), but there is no `getMatchPenalty`. This will cause a **ReferenceError** at runtime whenever a finished soccer match has a penalty score but `game.scores` periods sum to zero.
- **Fix:** Replace `getMatchPenalty` with `getMatchPenaltyPersistent` at line 613.

### 2. Penalty score +1 inflation displays factually wrong scores
- **Files:** `client/src/components/MatchRow.tsx` ~lines 247-250, `client/src/pages/MatchDetails.tsx` ~lines 369-393
- **Description:** Both MatchRow and MatchDetails add +1 to the penalty winner's raw score: `rawHomeScore + 1` if `penaltyScore.home > penaltyScore.away`. Standard football APIs return the score at end of extra time (e.g., 1-1 after 120 min), and penalties are tracked separately. Adding +1 to the winner displays "2-1" when the real score was "1-1 (PEN 5-3)" — factually wrong and misleading. The `homeWon`/`awayWon` highlight logic also depends on this inflated score.
- **Fix:** Remove the +1 inflation. Display the actual score as-is, and show penalty score separately via the existing `pen X:Y` sub-label. Bold/highlight the winner using `penaltyScore` comparison, not inflated aggregate.

### 3. `initialDateSkipped` prevents initial data fetch on 4 sport pages
- **Files:** `client/src/pages/Home.tsx`, `Tennis.tsx`, `Basketball.tsx`, `Hockey.tsx`
- **Description:** A new `initialDateSkipped` ref skips the first `fetchMatchesByDate` call when `selectedDateKey === todayKey`. On first page load (always today by default), **no fetch is triggered**. The page shows no matches until WS data arrives or the user switches dates. This is a **data-not-loading-on-first-visit** regression affecting all 4 main sport pages.
- **Fix:** Remove the `initialDateSkipped` logic entirely, or ensure MatchesContext pre-fetches today's data on mount.

### 4. `fetchTeamFixturesSync` blocks HTTP requests up to 4+ minutes
- **File:** `server/controllers/teams.controller.ts`
- **Description:** The old `fetchTeamFixturesBackground` (fire-and-forget async) was replaced with `fetchTeamFixturesSync` (awaited). It can make up to 8 league API calls with 3 retries each (24 calls), each with 12s timeout. Worst case: **288 seconds blocking a single HTTP response**. The old approach returned immediately with partial data and filled in asynchronously.
- **Fix:** Restore async/background fixture fetching, or add a hard timeout (e.g., 10s total) with partial-result return.

---

## MEDIUM BUGS

### 5. Removed transliteration digraphs degrade name quality
- **File:** `server/services/parsers.ts` ~lines 33-37 (removed)
- **Description:** Digraph entries (`tion→шн`, `ee→и`, `oo→у`, `ou→ау`, `ea→и`, `ai→ей`, `ow→оу`, etc.) were removed from `DIGRAPH_MAP`. Player and team names now transliterate character-by-character, producing lower-quality Russian text (e.g., "Everton" loses proper vowel handling). The new `fixLeagueName()` function compensates for common league names but not player/team names.
- **Fix:** Restore the digraph entries. They were working correctly and improve transliteration quality.

### 6. Score key `'4'` ambiguity — penalty vs extra time period
- **File:** `server/services/parsers.ts` ~line 578
- **Description:** `game.scores['4']` is checked as a penalty indicator (`penFromScores`), but key `'4'` is also iterated as a regular time period on line 600 (`for (const key of ['1', '2', '3', '4'])`). If a match has AET with 4 period scores but no penalties, it would be misidentified as having a penalty score AND counted in regular time total — producing incorrect scores.
- **Fix:** Use only `game.scores['pen']` or `game.scores['penalty']` for penalty detection. Remove `'4'` from the penalty check, or exclude `'4'` from the period sum when penalty is detected via that key.

### 7. Day 0 in finished polling creates duplicate API calls
- **File:** `server/services/polling.service.ts` ~line 282
- **Description:** Extended finished polling now includes offset `0` (today): `[0, -1, -2, ..., -days]`. Today's finished matches are **already fetched** by the regular (non-extended) finished polling at a faster interval. This doubles API calls for today's finished data and could cause race conditions where the extended poll overwrites newer cache data with slightly stale data.
- **Fix:** Restore the original range `[-1, -2, ..., -days]` which skips today.

### 8. Penalty cache can overwrite scores with 0:0
- **File:** `server/controllers/matches.controller.ts` ~lines 193-204
- **Description:** `getAllPenalties()` overlays penalty data onto finished matches, setting `homeScore = pen.rtScore.home` and `awayScore = pen.rtScore.away`. However, `setMatchPenalty` defaults to `rtHome = regularTimeScore?.home ?? 0`. If the caller didn't pass regular time scores (undefined), both become 0, and the overlay writes `0:0` over a valid score.
- **Fix:** Guard the overlay: only apply if `pen.rtScore.home + pen.rtScore.away > 0` or if the penalty was explicitly set with non-zero regular time scores.

### 9. Squad data always fetched even when lineup is available
- **File:** `server/controllers/matches.controller.ts` ~lines 878-901
- **Description:** Previously, squad data was fetched as a **fallback** when lineup was NOT available. The new version always fetches squad data (for both teams) to enrich lineup with biographical fields. This doubles the API calls for match details when lineups exist (`squaddata` × 2 extra calls per match detail request).
- **Fix:** Only fetch squad data when lineup is available AND player enrichment is desired. Consider caching squad data aggressively (24h+) or gating behind a query param.

### 10. Removed cache bootstrap fallback for first-time league details
- **File:** `server/controllers/leagues.controller.ts` ~lines 490-495
- **Description:** When `cachedDetails` is `null` (first fetch), the old code bootstrapped a minimal `cachedDetails` object with season data. The new code only writes to a separate `seasonCacheKey` and never creates the `cachedDetails` entry. Subsequent requests that check `cachedDetails` will still get `null` until the full details fetch completes through another path, causing an extra round-trip.
- **Fix:** Restore the bootstrap: `if (!cachedDetails) { cachedDetails = { id, name, ... season } }` and write to `detailsCacheKey`.

### 11. Inconsistent Russian translation dictionaries across files
- **Files:** `server/controllers/teams.controller.ts` (`LEAGUE_TRANSLATIONS`), `client/src/lib/countryNames.ts` (`TOURNAMENT_NAME_RU`)
- **Description:** Both files translate the same league names to Russian with **different results**. Examples: "Eredivisie" → "Эредивизи" vs "Эредивизие", "Champions League" → "Лига Чемпионов" vs "Лига чемпионов" (capitalization). The same league will display differently depending on which code path renders it (team detail vs match list).
- **Fix:** Consolidate into a single shared translation dictionary. Remove the duplicate from `teams.controller.ts` and import from `countryNames.ts` (or a shared `translations.ts`).

### 12. Silent error swallowing in teams controller
- **File:** `server/controllers/teams.controller.ts` ~line 580
- **Description:** `catch {}` blocks swallow h2h API errors with no logging at all. The old code at least logged the match ID on fetch failure. This makes debugging form data issues impossible in production.
- **Fix:** Add `logger.warn('Failed to fetch h2h for team', teamId, e.message)` in catch blocks.

### 13. WebSocket broadcast on cache miss removed
- **File:** `server/controllers/teams.controller.ts`
- **Description:** The old version broadcast via WebSocket when team detail cache misses filled (`broadcastOnCacheMiss('team', teamId, existing)`). This is completely removed in the new version, meaning clients won't get real-time updates when fixture data loads asynchronously.
- **Fix:** Restore the WebSocket broadcast call after cache population.

### 14. Regex injection via unescaped country names
- **File:** `client/src/lib/countryNames.ts` ~line 199
- **Description:** `new RegExp('\\s*' + countryName + '\\s*', 'gi')` injects `countryName` directly without escaping. Country names containing regex special chars (parentheses, dots, brackets — e.g., "US (Virgin Islands)") would throw or produce incorrect matches.
- **Fix:** Escape before injection: `countryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`.

### 15. `useMemo` with wrong dependency for URL params
- **File:** `client/src/pages/TeamDetails.tsx` ~line 351
- **Description:** `useMemo(() => new URLSearchParams(window.location.search).get('leagueId'), [id])` reads `window.location.search` but depends on `[id]`. If query params change without `id` changing, the memo is stale. Also, `window.location.search` inside `useMemo` is not reactive to URL changes.
- **Fix:** Use `useLocation()` from the router to read query params reactively, or use `useSearch()` hook.

---

## LOW BUGS

### 16. SQLite penalty operations fail silently
- **File:** `server/services/parsers.ts` ~lines 30-108
- **Description:** All SQLite calls (`ensurePenaltyTable`, `setMatchPenalty`, `getMatchPenaltyPersistent`, `getAllPenalties`) have bare `catch {}` blocks. If the database is unavailable or corrupt, penalties are silently lost with no logging.
- **Fix:** Add `logger.warn()` in catch blocks with operation context.

### 17. Fixtures cache protection prevents legitimate decreases
- **File:** `server/services/polling.service.ts` ~lines 850-854
- **Description:** New guard only caches fixtures data if `newCount >= existingCount`. If matches are cancelled or postponed (legitimate decrease), stale/cancelled matches persist until server restart.
- **Fix:** Allow decrease if the response was successful (HTTP 200 + non-empty). Only guard against empty/error responses.

### 18. UEFA label language inconsistency in sidebar
- **File:** `client/src/components/Sidebar.tsx` ~lines 24-25
- **Description:** `TOP_COMPETITIONS` changed from `'УЕФА'` (Russian) to `'UEFA'` (English) for Champions League and Europa League country labels. Every other country in the array uses Russian. This is the only non-Russian label.
- **Fix:** Use `'УЕФА'` for consistency, or change all to English (design decision).

### 19. Stale data visible during date switching
- **Files:** `client/src/pages/Finished.tsx`, `Schedule.tsx`
- **Description:** Loading condition changed from `isDateLoading` to `(isDateLoading && matchesByLeague.length === 0)`. When switching dates with stale data from a previous date, users briefly see the wrong date's matches until new data arrives.
- **Fix:** Show loading skeleton when date changes, or clear stale data on date switch.

### 20. Aggressive fuzzy name matching for goal side detection
- **Files:** `server/controllers/matches.controller.ts` (`reconcileEventsWithLineup`), `client/src/pages/MatchDetails.tsx` (`findPlayerByName`)
- **Description:** Both server and client use substring matching on name parts >= 3 characters. Short names like "Ким" (3 chars) could match "Аким" or "Кимберли". False positives assign goals to the wrong team. Server also does score-validation flip that reverses ALL events (including cards, subs) if goal tallies appear reversed.
- **Fix:** Increase minimum substring length to 4-5 characters. Only flip goal events during score validation, not cards/substitutions.

### 21. Draw indicator color changed from gray to yellow
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** Draw indicator changed from `bg-gray-500/20` to `bg-yellow-500/20`, stroke `#9ca3af` → `#eab308`. This is a visual style change that differs from the rest of the app.
- **Fix:** Design decision — evaluate consistency with existing color scheme.

### 22. Dead code: `isFavorite` and `toggleFavoriteTeam` computed but unused
- **File:** `client/src/pages/TeamDetails.tsx` ~line 451
- **Description:** `isFavorite` boolean and `toggleFavoriteTeam` function are computed but never referenced in the JSX (the Star button was removed).
- **Fix:** Either restore the Star button (see Feature Regression #25) or remove the dead code.

### 23. Hardcoded season-specific UCL dates in PlayoffBracket
- **File:** `client/src/components/PlayoffBracket.tsx` ~lines 1077-1082
- **Description:** `UCL_FALLBACK_DATES` contains hardcoded Russian-language date strings (e.g., `'4/5 и 11/12 мар.'`) specific to one season. When a new season starts, these will be wrong.
- **Fix:** Remove fallback dates or compute them from fixture data. League IDs `'1067'` and `'34541'` are also hardcoded.

---

## FEATURE REGRESSIONS

### 24. League name text removed from LeagueDetails header
- **File:** `client/src/pages/LeagueDetails.tsx` ~lines 478-480 (removed)
- **Description:** The `<span data-testid="text-league-name">` displaying `{leagueCountry} - {leagueName}` was deleted. The header now only shows a small flag icon and season selector. Users cannot see which league they are viewing.
- **Fix:** Restore the league name text in the header alongside the flag.

### 25. Favorite team Star button removed from TeamDetails
- **File:** `client/src/pages/TeamDetails.tsx`
- **Description:** The `<Button data-testid="button-favorite-team">` with Star icon was completely removed from the UI. `toggleFavoriteTeam` and `isFavorite` are still computed but never rendered. Users can no longer favorite/unfavorite teams from the team detail page.
- **Fix:** Restore the Star button in the redesigned header.

### 26. `isPlayoff` guard removed from standings tab
- **File:** `client/src/pages/MatchDetails.tsx`
- **Description:** The old code conditionally showed the "Таблица" tab only for non-playoff matches: `hasLeagueTable = ... && !isPlayoff`. The new code always shows it. For playoff matches with no standings data, users see a useless empty tab showing "Нет данных".
- **Fix:** Restore the `!isPlayoff` guard, or only show the tab when standings data is available.

### 27. TeamDetails calendar defaults to scheduled-only
- **File:** `client/src/pages/TeamDetails.tsx`
- **Description:** Calendar tab's `calendarMatchFilter` defaults to `'scheduled'` (upcoming only). The old version showed both scheduled and finished matches. Users may not discover the filter tabs to see finished matches.
- **Fix:** Default to `'all'` to match previous behavior, or default to a contextual choice (show finished if more finished matches exist, etc.).

### 28. TeamDetails overview filters by selected league
- **File:** `client/src/pages/TeamDetails.tsx`
- **Description:** Overview tab now filters matches by `selectedLeagueId`. If the auto-selected league has no current matches, the overview appears empty even though matches in other leagues exist.
- **Fix:** Show all matches in overview by default, with a league filter as an opt-in.

---

## DEPLOYMENT/CONFIG ISSUES

### 29. Replit Agent state files should be excluded
- **Files:** `.local/state/replit/agent/` (70+ `.agent_state_*.bin` files, `filesystem_state.json`, `progress_tracker.md`)
- **Description:** Replit Agent internal state dump containing binary checkpoint data from the AI agent session. These could potentially contain conversation history or API keys. Never commit these.
- **Fix:** Add `.local/` to `.gitignore`.

### 30. `trust proxy` enables header spoofing when exposed directly
- **File:** `server/index.ts` ~line 24
- **Description:** `app.set('trust proxy', 1)` trusts the first proxy hop's `X-Forwarded-For` header. Correct for reverse-proxy deployments (Nginx, Cloudflare). However, if the app is ever exposed directly, attackers could spoof `X-Forwarded-For` to bypass IP-based rate limiting.
- **Fix:** Acceptable for current deployment behind proxy. Document the requirement in deployment notes.

---

## GOOD CHANGES IN zipdeployer-7 TO INTEGRATE

### Server-Side

1. **Penalty shootout tracking with SQLite persistence** (`parsers.ts`) — `setMatchPenalty`, `getMatchPenaltyPersistent`, `getAllPenalties` with `ensurePenaltyTable`. Persists PEN data across server restarts. HIGH value.
2. **PEN detection in finished match parser** (`parsers.ts`) — Detects penalty scores from `game.scores`, computes regular-time score vs penalty score, sets `matchPhase: 'PEN'` and `penaltyScore`. HIGH value.
3. **`fixLeagueName()` post-processing** (`parsers.ts`) — Hardcoded overrides for common league name transliteration errors (Premier League, La Liga, Champions League, etc.). MEDIUM value.
4. **Enhanced squad/lineup parsing** (`parsers.ts`) — `nameAliases`, `birthdate`, `height`, `weight`, `foot`, `marketValue`, `memberSince`, `stats` from squad data enrichment. MEDIUM value.
5. **PEN state preservation in live polling** (`polling.service.ts`) — Preserves `matchPhase: 'PEN'` across poll cycles since the API only briefly reports `time_status=7`. Prevents PEN→live flicker. HIGH value.
6. **League fixtures cache protection** (`polling.service.ts`) — Guards against caching fewer fixtures than existing (prevents data loss from partial API responses). MEDIUM value (but needs fix for legitimate decreases — #17).
7. **International league team deduplication** (`polling.service.ts`) — `INTERNATIONAL_LEAGUE_COUNTRIES` Set prevents international competition matches from overwriting domestic league data for teams. MEDIUM value.
8. **Penalty overlay on finished matches** (`matches.controller.ts`) — `getAllPenalties()` applied to getMatches, getFinishedMatches responses. Enriches finished PEN matches with phase and penalty score. HIGH value (but needs guard — #8).
9. **Event-lineup reconciliation** (`matches.controller.ts`) — `reconcileEventsWithLineup` cross-references goals with lineup data using player IDs and fuzzy name matching. Score-validation flip as sanity check. MEDIUM value.
10. **Squad data enrichment for lineups** (`matches.controller.ts`) — Biographical fields (birthdate, height, stats, etc.) merged into lineup players. Enables player popup feature. MEDIUM value.
11. **Season cache separation** (`leagues.controller.ts`) — Separate `league:season:{id}` cache key decouples season data from full league details. LOW value.
12. **Team form data (W/D/L)** (`teams.controller.ts`) — `fetchTeamVenueManagerAndForm` now fetches h2h data to compute recent form. `TeamFormMatch[]` populated in response. HIGH value.
13. **Domestic league resolution** (`teams.controller.ts`) — `findDomesticLeagueId()` resolves teams in international competitions to their domestic league. Searches polled data + hardcoded `COUNTRY_DOMESTIC_LEAGUES`. MEDIUM value.
14. **Country code inference from squad** (`teams.controller.ts`) — `inferCountryFromSquad()` determines team country from most common nationality among players. MEDIUM value.
15. **Extensive Russian league translations** (`teams.controller.ts`) — 65 regex/replacement pairs in `LEAGUE_TRANSLATIONS`. HIGH value (but needs consolidation — #11).
16. **Tournament name translations** (`countryNames.ts`) — `TOURNAMENT_NAME_RU` with 32 league name mappings + `translateTournament()` function. `parseLeagueFullName()` now returns Russian tournament names. MEDIUM value.
17. **`trust proxy` setting** (`server/index.ts`) — Correct for proxied deployments. Makes `req.ip` return real client IP and `req.protocol` return correct protocol. LOW value.

### Client-Side

18. **`penaltyScore` in matchFingerprint** (`MatchesContext.tsx`) — Fixes a latent bug where penalty score changes were silently dropped because they weren't part of the fingerprint comparator. HIGH value (bugfix).
19. **GB subdivision flag resolution** (`LeagueFlag.tsx`) — `resolveGbSubdivision()` parses Russian league names to determine England/Scotland/Wales/NI flag instead of generic UK flag. MEDIUM value.
20. **`gb-eng` flag code fix** (`Sidebar.tsx`) — Corrects England flag from Union Jack (`gb`) to St George's Cross (`gb-eng`), matching `countryUtils.ts`. LOW value (bugfix).
21. **Search dropdown z-index fix** (`Sidebar.tsx`) — `relative z-50` on search results prevents stacking behind other sidebar elements. LOW value (bugfix).
22. **PEN/AET status display in MatchRow** (`MatchRow.tsx`) — Finished match status shows "PEN" (yellow) or "DV" for AET instead of generic "Itog". Penalty score sub-label in both mobile and desktop. HIGH value (but needs score fix — #2).
23. **PlayoffBracket component** (`PlayoffBracket.tsx`) — Full UEFA bracket visualization for UCL/UEL/UECL. Interactive cards, SVG connectors, aggregate scoring. HIGH value.
24. **Playoff bracket in LeagueDetails** (`LeagueDetails.tsx`) — Integrates `PlayoffBracket` for tournament leagues with `TOURNAMENT_LEAGUE_IDS`. MEDIUM value.
25. **Standings headers translated to Russian** (`LeagueDetails.tsx`) — P→И, W→В, D→Н, L→П, GF→ЗМ, GA→ПМ, GD→РМ, Pts→О. Zone labels also translated. MEDIUM value.
26. **Player popup modal** (`MatchDetails.tsx`) — Clickable player names in match events timeline. Shows match events, bio, stats in a modal. HIGH value.
27. **Improved goal side detection** (`MatchDetails.tsx`) — `detectTeamSide` uses player IDs from lineup, fuzzy name matching, and score-pattern validation. More accurate than pure text matching. MEDIUM value.
28. **Team league selector** (`TeamDetails.tsx`) — Header shows clickable league names that filter all views. MEDIUM value.
29. **Calendar tab redesign** (`TeamDetails.tsx`) — League grouping, round grouping, match type filters. MEDIUM value.
30. **Squad list redesign** (`TeamDetails.tsx`) — Expandable player cards with jersey SVGs, biographical details, season stats. MEDIUM value.
31. **Additive type extensions** (`shared/types/index.ts`, `client/src/types/index.ts`) — `TeamDetails.form`, `SquadPlayer.nameOriginal`, `LineupPlayer` enrichment fields, `MatchEvent` player IDs and original names, `PlayerSeasonStats`. All optional. LOW value.
32. **`LeagueFlag` replacing raw `<img>`** (`Home.tsx`, `LeagueDetails.tsx`) — Uses component with fallback logic instead of raw `flagcdn.com` img. LOW value.
33. **Team links with query params** (`LeagueDetails.tsx`, `MatchDetails.tsx`) — `/team/{id}?leagueId={id}&country={cc}` enables league-aware team details. LOW value.

---

## INTEGRATION CHECKLIST

Priority order for integrating zipdeployer-7 changes:

**Phase 0: Pre-integration prep**
- [ ] Verify what the API returns for `match.homeTeam.score` in penalty matches — does it include the PEN-winning goal or just regular time? This determines fix strategy for #2.
- [ ] Decide whether `fetchTeamFixturesSync` (blocking) or `fetchTeamFixturesBackground` (async) is the desired pattern for team details (#4).

**Phase 1: Fix critical bugs in the new code before integrating**
- [ ] **Fix Critical #1:** Replace `getMatchPenalty` with `getMatchPenaltyPersistent` in `parsers.ts` line 613.
- [ ] **Fix Critical #2:** Remove +1 score inflation in `MatchRow.tsx` and `MatchDetails.tsx`. Display actual scores + separate penalty label.
- [ ] **Fix Critical #3:** Remove `initialDateSkipped` logic from `Home.tsx`, `Tennis.tsx`, `Basketball.tsx`, `Hockey.tsx`.
- [ ] **Fix Critical #4:** Restore async fixture fetching in `teams.controller.ts`, or add a hard timeout with partial-result return.

**Phase 2: Apply server-side improvements (fix medium bugs inline)**
- [ ] Apply `parsers.ts` changes — PEN tracking, `fixLeagueName`, squad enrichment, penalty detection. **Restore** transliteration digraphs (#5). **Fix** score key `'4'` ambiguity (#6). **Add** logging to SQLite catch blocks (#16).
- [ ] Apply `polling.service.ts` changes — PEN preservation, fixtures protection, international dedup. **Remove** day 0 from finished offsets (#7). **Fix** fixtures guard to allow legitimate decreases (#17).
- [ ] Apply `matches.controller.ts` changes — penalty overlay, event reconciliation, squad enrichment. **Add** guard to penalty overlay for 0:0 scores (#8). **Consider** gating squad fetch behind a param (#9).
- [ ] Apply `leagues.controller.ts` changes — season cache separation. **Restore** bootstrap fallback (#10).
- [ ] Apply `teams.controller.ts` changes — form data, country detection, translations. **Fix** empty catch blocks (#12). **Restore** WS broadcast (#13). **Consolidate** translations with `countryNames.ts` (#11).
- [ ] Apply `countryNames.ts` changes — tournament translations, EU code. **Fix** regex injection (#14).
- [ ] Apply `server/index.ts` change — `trust proxy` setting (#30). Document deployment requirement.

**Phase 3: Apply shared type changes (prerequisite for client changes)**
- [ ] Apply `shared/types/index.ts` changes — all additive, safe to merge
- [ ] Apply `client/src/types/index.ts` changes — all additive, safe to merge

**Phase 4: Apply client-side improvements (fix regressions inline)**
- [ ] Apply `MatchesContext.tsx` change — penaltyScore in fingerprint (bugfix, safe)
- [ ] Apply `LeagueFlag.tsx` changes — GB subdivision resolution (clean)
- [ ] Apply `Sidebar.tsx` changes — `gb-eng` fix, z-index fix. **Fix** UEFA label to `'УЕФА'` (#18).
- [ ] Apply `MatchRow.tsx` changes — PEN/AET status display, penalty score sub-label. **After** fixing score inflation (#2).
- [ ] Apply `MatchDetails.tsx` changes — player popup, goal detection, bracket, PEN display. **Restore** `isPlayoff` guard (#26). **Review** fuzzy matching thresholds (#20). **Evaluate** draw color change (#21).
- [ ] Apply `LeagueDetails.tsx` changes — bracket, standings translation, team links. **Restore** league name text in header (#24).
- [ ] Apply `TeamDetails.tsx` changes — league selector, form, calendar, squad. **Restore** favorite Star button (#25). **Fix** `useMemo` dependency (#15). **Remove** dead `isFavorite` code (#22). **Default** calendar to `'all'` (#27). **Show** all matches in overview (#28).
- [ ] Apply `PlayoffBracket.tsx` — new component. **Note** hardcoded season dates need maintenance (#23). **Add** error logging in catch blocks.
- [ ] Apply sport page changes — `Finished.tsx`/`Schedule.tsx` loading condition. **Consider** showing skeleton during date switch (#19).
- [ ] Apply `Home.tsx` changes — `LeagueFlag` component usage. **After** removing `initialDateSkipped` (#3).

**Phase 5: Cleanup**
- [ ] Add `.local/` to `.gitignore` (#29)
- [ ] Consolidate Russian translation dictionaries into single shared file (#11)
- [ ] Test all 4 sport pages load data on first visit (regression test for #3)
- [ ] Test penalty match display shows correct scores (regression test for #2)
- [ ] Test team detail page loads within reasonable time (regression test for #4)
- [ ] Test league detail page shows league name in header
- [ ] Test team detail page has working favorite Star button
- [ ] Test TeamDetails URL params are reactive when navigating between teams
