# Tennis Scoring Rules Reference

## Game Scoring (Points)

### Standard Ad Scoring (ATP/WTA singles, Grand Slam, high ITF)
- Points: 0 (Love), 15, 30, 40, Game
- At 40-40: Deuce
- After Deuce: Advantage for leader
  - Leader wins point → Game
  - Trailer wins point → back to Deuce
- Game does NOT end until +2 points after Deuce

### No-Ad Scoring (ATP/WTA doubles, many leagues, USTA, ITF low-level)
- Same scoring up to 40-40
- At 40-40: immediate Game (deciding point)
- No Deuce/Advantage

### Game Completion
- Trigger: player scores 4 points (or 4+ with +2 after Deuce)
- Serve alternates every game

## Set Completion Rules

### Standard Tiebreak Set (most tournaments: ATP, WTA, ITF high, Grand Slam)
- First to 6 games with 2-game lead: 6-0, 6-1, 6-2, 6-3, 6-4, 7-5
- At 6-6 → mandatory 7-point tiebreak (first to 7 with +2)
- Final set scores: 6-0, 6-4, 7-5, 7-6(4), etc.
- **NEVER** complete a set at 6-5 (always need +2 or tiebreak)

### Advantage Set (rare: some GS final sets pre-2019)
- Continues until +2 games: 7-5, 8-6, 12-10, etc.
- Never ends at 6-6

### Special Formats
- **Match tiebreak (MTB)**: At 1-1 sets in specific leagues (Laver Cup, USTA, ITF low, NCAA, all doubles)
  - 10-point tiebreak instead of full 3rd set
  - First to 10 with +2 difference
- **Short sets** (rare, 10&Under, Fast4): First to 4 games + tiebreak at 4-4

## Match Structure
- **Best of 3**: 2 sets to win (ATP/WTA singles)
- **Best of 5**: 3 sets to win (Grand Slam men's)

## Valid Final Scores
- Best of 3: 2-0, 2-1
- Best of 5: 3-0, 3-1, 3-2
- **INVALID**: 1-0, 1-1 (these indicate incomplete data)

## Score Display Format
- In-game points: "30:15" (server's score first)
- Set scores: "6:3, 4:6, 2:1"
- Tiebreak in progress: "6:6 (TB 4:2)"
- Match final: "2-1 (7-6(4), 4-6, 6-3)" or "2-1 (MTB 10-7)"

## Forward-Only State Management (Immutable Score Log)

### Core Principle
Every score update is a **final snapshot**. Rollbacks are forbidden. All updates are forward-only.

### Rules
1. **Game points**: Only progress forward (0→15→30→40→Game). Never backward within the same game.
   - Exception: Advantage → Deuce (A→40:40) is legitimate (not a rollback)
   - Detection: `isPointRollback()` in `tennis-points.service.ts`
2. **Games in set**: Total games played must not decrease between polls.
   - Detection: `totalGamesFromRawScore()` comparison
3. **Completed sets**: Once a set is complete (isSetComplete=true), its score is immutable.
4. **Completed matches**: Once finished, score cannot change (only enrichment to fix incomplete data is allowed).
5. **Score enrichment**: Only accepted if new total sets >= old total sets (never regress).

### Conflict Handling
| Conflict | Action |
|----------|--------|
| Game points rollback (40:15 → 40:0) | Keep old points, ignore new |
| Raw score total games decreased | Keep old rawScore and points |
| Eventdata score has fewer sets | Reject enrichment |

## Implementation Validation Checklist
- [x] `isSetComplete()`: 6+ games with 2-game lead OR 7-6 tiebreak
- [x] Never completes set at 6-5
- [x] Advantage sets handled (8-6, 12-10 via >= 6 && diff >= 2)
- [x] Match tiebreak at 1:1 sets (10-pt, >= 10 with diff >= 2)
- [x] Game points from API (15/30/40/Deuce/Ad)
- [x] Serve indicator from API playing_indicator
- [x] Set tiebreak display at 6:6 ("Тай-брейк")
- [x] Champion/Match tiebreak display at 1:1 ("Тай-брейк")
- [x] Score enrichment for invalid finals (1-0, 1-1 → fetch eventdata)
- [x] Tiebreak scores attached to 6:6 sets in parseTennisSets
