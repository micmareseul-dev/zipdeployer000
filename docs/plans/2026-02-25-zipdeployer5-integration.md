# zipdeployer-5 Integration Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Integrate the new version (zipdeployer-5) into the main codebase, fixing all critical bugs before they land.

**Architecture:** Copy changed files from `_new_version/` to the working tree in dependency order (shared types first, then server, then client). Apply targeted fixes for the 3 critical bugs inline during the copy. Comment out tennis config instead of accepting the deletion.

**Tech Stack:** TypeScript, React, Express, WebSocket, node-cache

**Source:** `/Users/suninrags/GolandProjects/zip_deployer/_new_version/`
**Target:** `/Users/suninrags/GolandProjects/zip_deployer/`

---

### Task 1: Commit current state as safety net

**Files:** none (git operation)

**Step 1: Stage and commit all current work**

```bash
git add -A
git commit -m "pre-integration snapshot: save state before zipdeployer-5 merge"
```

This gives us a rollback point if integration goes wrong.

---

### Task 2: Copy shared types (prerequisite for everything)

**Files:**
- Overwrite: `shared/types/index.ts`
- Overwrite: `client/src/types/index.ts`

**Step 1: Copy shared types from new version**

```bash
cp _new_version/shared/types/index.ts shared/types/index.ts
cp _new_version/client/src/types/index.ts client/src/types/index.ts
```

These are purely additive changes (new optional fields: `matchPhase`, `addedTime`, `penaltyScore`, `TeamManager`, `TeamStandingRow`, `teamLogoUrl`, etc.). No existing fields removed.

**Step 2: Verify no TypeScript errors in types**

```bash
npx tsc --noEmit shared/types/index.ts 2>&1 | head -20
```

**Step 3: Commit**

```bash
git add shared/types/index.ts client/src/types/index.ts
git commit -m "feat: add matchPhase, penaltyScore, TeamManager, TeamStandingRow types from v5"
```

---

### Task 3: Copy server-side files (no critical bugs here)

**Files to overwrite from `_new_version/server/`:**
- `config/index.ts`
- `controllers/leagues.controller.ts`
- `controllers/matches.controller.ts`
- `controllers/search.controller.ts`
- `controllers/teams.controller.ts`
- `data/static-leagues.ts`
- `index.ts`
- `services/parsers.ts`
- `services/polling.service.ts`
- `routes/leagues.routes.ts` (has the new `/fixtures` route)

**Step 1: Copy all server files**

```bash
cp _new_version/server/config/index.ts server/config/index.ts
cp _new_version/server/controllers/leagues.controller.ts server/controllers/leagues.controller.ts
cp _new_version/server/controllers/matches.controller.ts server/controllers/matches.controller.ts
cp _new_version/server/controllers/search.controller.ts server/controllers/search.controller.ts
cp _new_version/server/controllers/teams.controller.ts server/controllers/teams.controller.ts
cp _new_version/server/data/static-leagues.ts server/data/static-leagues.ts
cp _new_version/server/index.ts server/index.ts
cp _new_version/server/services/parsers.ts server/services/parsers.ts
cp _new_version/server/services/polling.service.ts server/services/polling.service.ts
cp _new_version/server/routes/leagues.routes.ts server/routes/leagues.routes.ts
```

**Step 2: Commit raw server copy**

```bash
git add server/
git commit -m "feat: copy server files from zipdeployer-5 (pre-fix)"
```

---

### Task 4: Fix server — comment out tennis config (not delete)

The new version deleted tennis polling endpoints. We need to comment them out instead, so we can re-enable later.

**Files:**
- Modify: `server/config/index.ts`
- Modify: `server/index.ts`

**Step 1: Re-add tennis polling endpoints as commented-out blocks in `server/config/index.ts`**

Open `server/config/index.ts` and find the polling endpoints array. After the last active endpoint, add commented-out tennis entries:

```typescript
// TODO: Re-enable for multi-sport launch
// {
//   name: 'live-tennis-matches',
//   url: `${config.externalApi.baseUrl}?token=${config.externalApi.apiKey}&task=livedata&sport=tennis`,
//   interval: config.polling.liveTennisInterval,
//   parser: parseLiveTennisMatches,
// },
// {
//   name: 'scheduled-tennis-matches',
//   url: `${config.externalApi.baseUrl}?token=${config.externalApi.apiKey}&task=predata&sport=tennis&day=today`,
//   interval: config.polling.scheduledInterval,
//   parser: parseScheduledTennisMatches,
// },
// {
//   name: 'finished-tennis-matches',
//   url: `${config.externalApi.baseUrl}?token=${config.externalApi.apiKey}&task=enddata&sport=tennis&day=today`,
//   interval: config.polling.finishedTennisInterval,
//   parser: parseFinishedTennisMatches,
// },
```

Also comment out the tennis API budget calculation block (find it in the old version at `server/config/index.ts` and add it back as comments).

**Step 2: Comment out `startTennisPointsPolling()` in `server/index.ts`**

Find where the old version called `startTennisPointsPolling()` (after server listen). Add it back commented:

```typescript
// TODO: Re-enable for multi-sport launch
// startTennisPointsPolling();
```

The import `import { startTennisPointsPolling, stopTennisPointsPolling }` already exists — keep it.

**Step 3: Commit**

```bash
git add server/config/index.ts server/index.ts
git commit -m "config: comment out tennis polling (disabled for soccer-only launch, not deleted)"
```

---

### Task 5: Fix server — hardcoded `soccer` in league/team logos

**Files:**
- Modify: `server/controllers/leagues.controller.ts` (~line 253)
- Modify: `server/controllers/teams.controller.ts`

**Step 1: Fix `transformTopPlayers` in leagues.controller.ts**

Find the line:
```typescript
teamLogo: p.team?.id && String(p.team.id) !== '0' ? `https://bookiesapi.com/api/team_img/soccer/${p.team.id}.png` : undefined,
```

Replace `soccer` with the `sport` parameter:
```typescript
teamLogo: p.team?.id && String(p.team.id) !== '0' ? `https://bookiesapi.com/api/team_img/${sport}/${p.team.id}.png` : undefined,
```

**Step 2: Fix standings logo in teams.controller.ts**

Find hardcoded `soccer` in the standings team logo URL and replace with the sport variable.

**Step 3: Commit**

```bash
git add server/controllers/leagues.controller.ts server/controllers/teams.controller.ts
git commit -m "fix: use sport param instead of hardcoded 'soccer' in team logo URLs"
```

---

### Task 6: Copy client components (non-page files)

**Files to overwrite from `_new_version/client/src/`:**
- `components/DateSelector.tsx`
- `components/Header.tsx`
- `components/LiveNowWidget.tsx`
- `components/MatchOfDay.tsx`
- `components/MatchRow.tsx`
- `components/NavigationFilters.tsx`
- `components/Sidebar.tsx`
- `components/WelcomeModal.tsx`
- `context/FavoritesContext.tsx`

**New file to copy:**
- `components/OddsToggle.tsx`

**Step 1: Copy all component files**

```bash
cp _new_version/client/src/components/DateSelector.tsx client/src/components/DateSelector.tsx
cp _new_version/client/src/components/Header.tsx client/src/components/Header.tsx
cp _new_version/client/src/components/LiveNowWidget.tsx client/src/components/LiveNowWidget.tsx
cp _new_version/client/src/components/MatchOfDay.tsx client/src/components/MatchOfDay.tsx
cp _new_version/client/src/components/MatchRow.tsx client/src/components/MatchRow.tsx
cp _new_version/client/src/components/NavigationFilters.tsx client/src/components/NavigationFilters.tsx
cp _new_version/client/src/components/Sidebar.tsx client/src/components/Sidebar.tsx
cp _new_version/client/src/components/WelcomeModal.tsx client/src/components/WelcomeModal.tsx
cp _new_version/client/src/context/FavoritesContext.tsx client/src/context/FavoritesContext.tsx
cp _new_version/client/src/components/OddsToggle.tsx client/src/components/OddsToggle.tsx
```

**Step 2: Commit**

```bash
git add client/src/components/ client/src/context/FavoritesContext.tsx
git commit -m "feat: copy client components from zipdeployer-5 (pre-fix)"
```

---

### Task 7: Copy client pages

**Files to overwrite from `_new_version/client/src/pages/`:**
- `Basketball.tsx`
- `Finished.tsx`
- `Hockey.tsx`
- `Home.tsx`
- `LeagueDetails.tsx`
- `MatchDetails.tsx`
- `Schedule.tsx`
- `TeamDetails.tsx`
- `Tennis.tsx`

**Step 1: Copy all page files**

```bash
cp _new_version/client/src/pages/Basketball.tsx client/src/pages/Basketball.tsx
cp _new_version/client/src/pages/Finished.tsx client/src/pages/Finished.tsx
cp _new_version/client/src/pages/Hockey.tsx client/src/pages/Hockey.tsx
cp _new_version/client/src/pages/Home.tsx client/src/pages/Home.tsx
cp _new_version/client/src/pages/LeagueDetails.tsx client/src/pages/LeagueDetails.tsx
cp _new_version/client/src/pages/MatchDetails.tsx client/src/pages/MatchDetails.tsx
cp _new_version/client/src/pages/Schedule.tsx client/src/pages/Schedule.tsx
cp _new_version/client/src/pages/TeamDetails.tsx client/src/pages/TeamDetails.tsx
cp _new_version/client/src/pages/Tennis.tsx client/src/pages/Tennis.tsx
```

**Step 2: Commit**

```bash
git add client/src/pages/
git commit -m "feat: copy client pages from zipdeployer-5 (pre-fix)"
```

---

### Task 8: CRITICAL FIX #1 — Restore sport-based merge in MatchesContext

The new version replaced `guardedMerge` with `mergeById` for scheduled/finished WS handlers. This causes stale match accumulation. We need to take the new version's file but restore `guardedMerge` for WS handlers.

**File:** `client/src/context/MatchesContext.tsx`

**Step 1: Copy the new version**

```bash
cp _new_version/client/src/context/MatchesContext.tsx client/src/context/MatchesContext.tsx
```

**Step 2: Fix the WS handler — restore sport extraction and guardedMerge**

In `handleWebSocketMessage`, find the `scheduled_matches_update` case (around line 152-156):

```typescript
// CURRENT (broken - no sport merge):
case 'scheduled_matches_update':
  if (message.data?.matches) {
    const incoming = message.data.matches.map(transformMatch);
    setScheduledMatches(prev => mergeById(prev, incoming));
  }
  break;
```

Replace with:

```typescript
case 'scheduled_matches_update':
  if (message.data?.matches) {
    const incoming = message.data.matches.map(transformMatch);
    const sport = message.data.sport;
    setScheduledMatches(prev => guardedMerge(prev, incoming, sport));
  }
  break;
```

Do the same for `finished_matches_update` (around line 158-162):

```typescript
case 'finished_matches_update':
  if (message.data?.matches) {
    const incoming = message.data.matches.map(transformMatch);
    const sport = message.data.sport;
    setFinishedMatches(prev => guardedMerge(prev, incoming, sport));
  }
  break;
```

**Step 3: Keep mergeById for HTTP fetch (it's fine there — HTTP returns all sports at once)**

The `fetchAllMatches` function's use of `mergeById` for scheduled/finished HTTP fetches is acceptable because HTTP returns all sports in one response. Only the WS handlers need sport-based merge.

**Step 4: Commit**

```bash
git add client/src/context/MatchesContext.tsx
git commit -m "fix(critical): restore sport-based merge for WS scheduled/finished handlers

mergeById never prunes stale matches per sport. Restored guardedMerge
for WS handlers which broadcast per-sport. Kept mergeById for HTTP
fetches which return all sports at once. Preserved new matchPhase,
addedTime, penaltyScore passthrough and fingerprinting."
```

---

### Task 9: CRITICAL FIX #2 — DateSelector breaking change is resolved

The new DateSelector removed `showDesktop`/`showMobile` props, BUT all new page files also removed usage of these props. Since we copied both the new DateSelector AND the new pages in Tasks 6-7, there is no prop mismatch.

**Verification only — no code changes needed.**

**Step 1: Verify no page still passes the old props**

```bash
grep -r "showDesktop\|showMobile" client/src/pages/ client/src/components/
```

Expected: no matches. If any matches found, remove those props from the calling code.

---

### Task 10: CRITICAL FIX #3 — Favorites routing mismatch

NavigationFilters generates `/hockey/favorites`, `/basketball/favorites`, `/tennis/favorites`, but pages check `location === '/favorites'`.

**Files:**
- Modify: `client/src/pages/Hockey.tsx`
- Modify: `client/src/pages/Basketball.tsx`
- Modify: `client/src/pages/Tennis.tsx`
- Modify: `client/src/pages/Home.tsx`

**Step 1: Fix each sport page**

In each file, find:
```typescript
const isFavoritesPage = location === '/favorites';
```

Replace with:
```typescript
const isFavoritesPage = location.endsWith('/favorites');
```

This handles both `/favorites` (soccer/home) and `/hockey/favorites`, `/basketball/favorites`, `/tennis/favorites`.

Do this in all 4 files.

**Step 2: Commit**

```bash
git add client/src/pages/Hockey.tsx client/src/pages/Basketball.tsx client/src/pages/Tennis.tsx client/src/pages/Home.tsx
git commit -m "fix(critical): fix favorites routing - use endsWith for sport-specific paths

NavigationFilters generates /hockey/favorites etc but pages only
checked for exact '/favorites'. Now matches all sport-specific paths."
```

---

### Task 11: Verify build compiles

**Step 1: Run TypeScript check**

```bash
npx tsc --noEmit 2>&1 | head -50
```

Fix any type errors that surface. Common issues to expect:
- Missing imports (if any component was renamed)
- Type mismatches on new optional fields

**Step 2: Run the dev build**

```bash
npm run build 2>&1 | tail -30
```

If build succeeds, commit any remaining fixes:

```bash
git add -A
git commit -m "fix: resolve type errors from v5 integration"
```

---

### Task 12: Clean up `_new_version` directory

**Step 1: Remove the copied new version**

```bash
rm -rf _new_version/
```

**Step 2: Commit**

```bash
git add -A
git commit -m "chore: remove _new_version comparison directory"
```

---

## Summary of Critical Fixes

| # | Bug | Fix | Task |
|---|-----|-----|------|
| 1 | MatchesContext stale data (mergeById replaces guardedMerge for WS) | Restore `guardedMerge` with sport extraction for scheduled/finished WS handlers | Task 8 |
| 2 | DateSelector `showDesktop`/`showMobile` props removed | Resolved: new pages don't pass these props. Both sides updated together. | Task 9 (verify only) |
| 3 | Favorites routing mismatch (`=== '/favorites'` vs `/hockey/favorites`) | Change to `location.endsWith('/favorites')` in all 4 sport pages | Task 10 |

## Medium Fixes Deferred (do after integration)

These are documented in `steps.md` and can be addressed in follow-up commits:
- Sidebar hardcoded "Футбол" label (#4)
- Static league API ID collision `'72'` (#5)
- Pinned leagues not shown in sidebar (#8)
- LeagueDetails `dataComplete` never set from initial fetch (#9)
- LiveNowWidget missing "show all" button (#15)
- Sidebar missing favorites link (#16)
