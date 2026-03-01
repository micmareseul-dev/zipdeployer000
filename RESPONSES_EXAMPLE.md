# Bookies API Response Examples

**Base URL:** `https://bookiesapi.com/api/get.php`
**Authentication:** `login={username}&token={api_key}`

---

## Table of Contents

1. [Live Data](#1-live-data)
2. [Live Data with Statistics](#2-live-data-with-statistics)
3. [Pre-Match Data](#3-pre-match-data)
4. [Finished Matches](#4-finished-matches)
5. [Event Data (Match Details)](#5-event-data-match-details)
6. [Head-to-Head](#6-head-to-head)
7. [Chronology](#7-chronology)
8. [Odds](#8-odds)
9. [All Odds](#9-all-odds)
10. [Odds Chronology](#10-odds-chronology)
11. [League Table](#11-league-table)
12. [League Info (Top Scorers)](#12-league-info-top-scorers)
13. [Squad Data](#13-squad-data)
14. [Player Data](#14-player-data)
15. [Lineup Data](#15-lineup-data)
16. [Paginated Endpoints](#16-paginated-endpoints)

---

## 1. Live Data

**Endpoint:** `?task=livedata&sport={sport}`
**Sports:** `soccer`, `tennis`, `basketball`, `icehockey`, etc.

### Soccer Live

```json
{
  "time_request": 4.34,
  "capacity_requests": "1000",
  "remain_requests": 999,
  "last_time_your_key": "27.12.2025 16:17:10",
  "games_live": [
    {
      "game_id": "11170366",
      "time": "1766565000",
      "time_status": "1",
      "league": {
        "name": "Кубок Таиланда - Дивизион 3",
        "cc": "th",
        "id": "39113"
      },
      "home": {
        "name": "Тап Луанг Юнайтед",
        "id": "771963",
        "image_id": "950749",
        "cc": "th"
      },
      "away": {
        "name": "Нонтхабури Юнайтед",
        "id": "355877",
        "image_id": "369534",
        "cc": "th"
      },
      "timer": "87:53",
      "score": "0:0",
      "bet365_id": "186821979"
    }
  ]
}
```

### Tennis Live

```json
{
  "games_live": [
    {
      "game_id": "11170280",
      "time": "1766565000",
      "time_status": "1",
      "league": {
        "name": "ITF M15 Монастир",
        "cc": "",
        "id": "13828"
      },
      "home": {
        "name": "Бернардо Мунк Меса",
        "id": "657752",
        "image_id": "0",
        "cc": "es"
      },
      "away": {
        "name": "Манас Манодж Дхамне",
        "id": "704920",
        "image_id": "0",
        "cc": "in"
      },
      "timer": "0:00",
      "score": "3:6,4:5"
    }
  ]
}
```

**Note:** Tennis score format is `"set1_home:set1_away,set2_home:set2_away,..."`

### Basketball Live

```json
{
  "games_live": [
    {
      "game_id": "10303670",
      "time": "1766570400",
      "time_status": "1",
      "league": {
        "name": "Южная Корея - КБЛ",
        "cc": "kr",
        "id": "2148"
      },
      "home": {
        "name": "KCC Иджис",
        "id": "52580",
        "image_id": "126292",
        "cc": "kr"
      },
      "away": {
        "name": "Сеул Тандерс",
        "id": "48858",
        "image_id": "126282",
        "cc": "kr"
      },
      "timer": "0:25",
      "score": "28:21",
      "bet365_id": "186467614"
    }
  ]
}
```

### Ice Hockey Live

```json
{
  "games_live": [
    {
      "game_id": "11172345",
      "time": "1766566800",
      "time_status": "1",
      "league": {
        "name": "Казахстан - МХЛ",
        "cc": "kz",
        "id": "12137"
      },
      "home": {
        "name": "Барыс U20",
        "id": "235866",
        "image_id": "676373",
        "cc": "kz"
      },
      "away": {
        "name": "Кулагер U20",
        "id": "1182829",
        "image_id": "523430",
        "cc": "kz"
      },
      "timer": "1:57",
      "score": "9:0",
      "bet365_id": "186827409"
    }
  ]
}
```

---

## 2. Live Data with Statistics

**Endpoint:** `?task=livedatasoccerstats`
**Note:** Soccer only, includes detailed match statistics

```json
{
  "success": 1,
  "pager": {
    "page": 1,
    "per_page": 1000,
    "total": 28
  },
  "results": [
    {
      "id": "11170366",
      "sport_id": "1",
      "time": "1766565000",
      "time_status": "1",
      "league": {
        "id": "39113",
        "name": "Кубок Таиланда - Дивизион 3",
        "cc": "th"
      },
      "home": {
        "id": "771963",
        "name": "Тап Луанг Юнайтед",
        "image_id": "950749",
        "cc": "th"
      },
      "away": {
        "id": "355877",
        "name": "Нонтхабури Юнайтед",
        "image_id": "369534",
        "cc": "th"
      },
      "ss": "0-0",
      "scores": {
        "1": { "home": "0", "away": "0" },
        "2": { "home": "0", "away": "0" }
      },
      "bet365_id": "186821979",
      "timer": {
        "tm": 87,
        "ts": 53,
        "tt": "1",
        "ta": 0,
        "md": 1
      },
      "stats": {
        "attacks": ["59", "62"],
        "corners": ["10", "5"],
        "corner_h": ["4", "2"],
        "dangerous_attacks": ["40", "38"],
        "goals": ["0", "0"],
        "off_target": ["8", "8"],
        "on_target": ["4", "4"],
        "penalties": ["0", "0"],
        "possession_rt": ["48", "52"],
        "redcards": ["0", "0"],
        "substitutions": ["4", "5"],
        "yellowcards": ["2", "5"]
      }
    }
  ]
}
```

**Key Differences from `livedata`:**
- Uses `ss` instead of `score` (format: `"0-0"` vs `"0:0"`)
- Includes `scores` object with half-time scores (`"1"`) and full-time (`"2"`)
- Includes `timer` object with structured time data
- Includes `stats` object with match statistics (arrays: `[home, away]`)

---

## 3. Pre-Match Data

**Endpoint:** `?task=predata&sport={sport}&day={day}`
**Day options:** `today`, `YYYYMMDD`, or use `from` and `to` for date range

```json
{
  "time_request": 0.001,
  "capacity_requests": "1000",
  "remain_requests": 996,
  "date_games": "24.12.2025",
  "games_pre": [
    {
      "game_id": "11172898",
      "time": "1766568000",
      "time_status": "0",
      "league": {
        "id": "33440",
        "name": "Esoccer Adriatic League - 10 мин.",
        "cc": null
      },
      "home": {
        "id": "862057",
        "name": "Italy (Samuel) Esports",
        "image_id": "1015945",
        "cc": null
      },
      "away": {
        "id": "1026732",
        "name": "Germany (Mateo) Esports",
        "image_id": "1164631",
        "cc": null
      },
      "round": null,
      "bet365_id": null
    }
  ]
}
```

**Time Status Values:**
- `0` = Scheduled (not started)
- `1` = In-play (1st half/period)
- `2` = In-play (2nd half/period)
- `3` = Finished
- `4` = Postponed/Cancelled

---

## 4. Finished Matches

**Endpoint:** `?task=enddata&sport={sport}&day={day}`

```json
{
  "time_request": 0.001,
  "date_games": "24.12.2025",
  "games_end": [
    {
      "game_id": "11172952",
      "time": "1766570760",
      "time_status": "3",
      "league": {
        "id": "22614",
        "name": "Esoccer Battle - 8 мин.",
        "cc": null
      },
      "home": {
        "id": "1216365",
        "name": "Al Ahli (DaVa)",
        "image_id": null,
        "cc": null
      },
      "away": {
        "id": "1079746",
        "name": "Gangwon FC (dm1trena)",
        "image_id": null,
        "cc": null
      },
      "round": null,
      "score": "3:4"
    }
  ]
}
```

---

## 5. Event Data (Match Details)

**Endpoint:** `?task=eventdata&game_id={game_id}`

```json
{
  "success": 1,
  "results": [
    {
      "id": "11170366",
      "sport_id": "1",
      "time": "1766565000",
      "time_status": "1",
      "league": {
        "id": "39113",
        "name": "Кубок Таиланда - Дивизион 3",
        "cc": "th"
      },
      "home": {
        "id": "771963",
        "name": "Тап Луанг Юнайтед",
        "image_id": "950749",
        "cc": "th"
      },
      "away": {
        "id": "355877",
        "name": "Нонтхабури Юнайтед",
        "image_id": "369534",
        "cc": "th"
      },
      "ss": "0-0",
      "timer": {
        "tm": 88,
        "ts": 17,
        "tt": "1",
        "ta": 0,
        "md": 1
      },
      "scores": {
        "1": { "home": "0", "away": "0" },
        "2": { "home": "0", "away": "0" }
      },
      "stats": {
        "attacks": ["59", "62"],
        "corners": ["10", "5"],
        "dangerous_attacks": ["40", "38"],
        "possession_rt": ["48", "52"],
        "yellowcards": ["2", "5"],
        "redcards": ["0", "0"]
      },
      "extra": {
        "length": "90"
      },
      "events": [
        {
          "id": "277142255",
          "text": "1' - 1st Corner - Nonthaburi United"
        },
        {
          "id": "277143821",
          "text": "14' ~ 1st Yellow Card ~  ~(Nonthaburi United)"
        },
        {
          "id": "277147708",
          "text": "Score After First Half - 0-0"
        }
      ]
    }
  ]
}
```

**Event text patterns:**
- `"X' - Nth Corner - TeamName"` - Corner kick
- `"X' ~ Nth Yellow Card ~ PlayerName ~(TeamName)"` - Yellow card
- `"X' - Goal! - TeamName"` - Goal scored
- `"Score After First Half - X-Y"` - Half-time
- `"X' - Substitution - In: Player1, Out: Player2 (TeamName)"` - Substitution

---

## 6. Head-to-Head

**Endpoint:** `?task=h2h&game_id={game_id}`

```json
{
  "success": 1,
  "results": {
    "h2h": [
      {
        "id": "9186195",
        "sport_id": "1",
        "league": {
          "id": "39113",
          "name": "Кубок Таиланда - Дивизион 3",
          "cc": "th"
        },
        "home": {
          "id": "355877",
          "name": "Нонтхабури Юнайтед",
          "image_id": "369534",
          "cc": "th"
        },
        "away": {
          "id": "771963",
          "name": "Тап Луанг Юнайтед",
          "image_id": "950749",
          "cc": "th"
        },
        "time": "1732955400",
        "ss": "3-4",
        "time_status": "3"
      }
    ],
    "home": [
      {
        "id": "11124511",
        "league": { "id": "39113", "name": "Кубок Таиланда - Дивизион 3" },
        "home": { "id": "363285", "name": "ФК Тонбури Юнайтед" },
        "away": { "id": "771963", "name": "Тап Луанг Юнайтед" },
        "time": "1765701000",
        "ss": "2-0",
        "time_status": "3"
      }
    ],
    "away": [
      {
        "id": "11124515",
        "league": { "id": "39113", "name": "Кубок Таиланда - Дивизион 3" },
        "home": { "id": "355877", "name": "Нонтхабури Юнайтед" },
        "away": { "id": "363289", "name": "Other Team" },
        "time": "1765701000",
        "ss": "1-1",
        "time_status": "3"
      }
    ]
  }
}
```

**Response structure:**
- `h2h`: Previous matches between these two teams
- `home`: Recent matches of the home team
- `away`: Recent matches of the away team

---

## 7. Chronology

**Endpoint:** `?task=chronology&game_id={game_id}`
**Note:** Minute-by-minute statistics progression

```json
{
  "success": 1,
  "results": {
    "attacks": {
      "home": [
        { "time_str": "0", "val": "0", "created_at": "1766564657" },
        { "time_str": "1", "val": "1", "created_at": "1766565102" },
        { "time_str": "4", "val": "2", "created_at": "1766565276" },
        { "time_str": "9", "val": "7", "created_at": "1766565601" }
      ],
      "away": [
        { "time_str": "0", "val": "0", "created_at": "1766564657" },
        { "time_str": "2", "val": "1", "created_at": "1766565175" }
      ]
    },
    "corners": {
      "home": [...],
      "away": [...]
    },
    "possession_rt": {
      "home": [...],
      "away": [...]
    }
  }
}
```

**Available stats:** `attacks`, `corners`, `dangerous_attacks`, `goals`, `on_target`, `off_target`, `possession_rt`, `yellowcards`, `redcards`

---

## 8. Odds

**Endpoint:** `?task=odds&game_id={game_id}`

```json
{
  "time_request": 3.44,
  "game_id": "11170366",
  "odds": {
    "Bet365": {
      "prematch": [
        {
          "home_od": "1.833",
          "draw_od": "3.400",
          "away_od": "3.600",
          "ss": null,
          "time_str": null,
          "add_time": "1766507027"
        },
        {
          "home_od": "1.900",
          "handicap": "-0.5",
          "away_od": "1.900",
          "ss": null,
          "time_str": null,
          "add_time": "1766507276"
        },
        {
          "over_od": "2.000",
          "handicap": "2.5",
          "under_od": "1.800",
          "ss": null,
          "time_str": null,
          "add_time": "1766507276"
        }
      ],
      "kickoff": [
        {
          "home_od": "1.800",
          "draw_od": "3.500",
          "away_od": "4.000",
          "ss": "0-0",
          "time_str": "2",
          "add_time": "1766565134"
        }
      ],
      "live": [
        {
          "home_od": "5.500",
          "draw_od": "1.250",
          "away_od": "8.500",
          "ss": "0-0",
          "time_str": "88",
          "add_time": "1766571522"
        }
      ]
    },
    "10Bet": { ... },
    "Ladbrokes": { ... }
  }
}
```

**Odds types:**
- 1x2: `home_od`, `draw_od`, `away_od`
- Asian Handicap: `home_od`, `handicap`, `away_od`
- Over/Under: `over_od`, `handicap`, `under_od`

**Phases:**
- `prematch`: Before match starts
- `kickoff`: At kick-off
- `live`: During match (includes `ss` score and `time_str` minute)

---

## 9. All Odds

**Endpoint:** `?task=allodds&game_id={game_id}`
**Note:** More detailed odds structure with bet type IDs

```json
{
  "success": 1,
  "results": {
    "Bet365": {
      "matching_dir": 1,
      "odds_update": {
        "1_1": 1766571558,
        "1_2": 1766571558,
        "1_3": 1766571558
      },
      "odds": {
        "start": {
          "1_1": {
            "id": "262121400",
            "home_od": "1.833",
            "draw_od": "3.400",
            "away_od": "3.600"
          },
          "1_2": {
            "id": "234770646",
            "home_od": "1.900",
            "handicap": "-0.5",
            "away_od": "1.900"
          },
          "1_3": {
            "id": "401956980",
            "over_od": "2.000",
            "handicap": "2.5",
            "under_od": "1.800"
          }
        },
        "kickoff": { ... },
        "end": {
          "1_1": {
            "home_od": "5.500",
            "draw_od": "1.222",
            "away_od": "9.000",
            "ss": "0-0",
            "time_str": "88"
          }
        }
      }
    }
  }
}
```

**Bet type IDs:**
- `1_1`: 1x2 (Match Result)
- `1_2`: Asian Handicap
- `1_3`: Over/Under Total Goals

---

## 10. Odds Chronology

**Endpoint:** `?task=oddschronology&game_id={game_id}`
**Note:** Historical odds changes during match

```json
{
  "success": 1,
  "results": {
    "1_1": [
      {
        "id": "262196911",
        "home_od": "6.000",
        "draw_od": "1.222",
        "away_od": "9.000",
        "ss": "0-0",
        "time_str": "89",
        "add_time": "1766571572"
      },
      {
        "id": "262196889",
        "home_od": "5.500",
        "draw_od": "1.222",
        "away_od": "9.000",
        "ss": "0-0",
        "time_str": "88",
        "add_time": "1766571555"
      }
    ],
    "1_2": [...],
    "1_3": [...]
  }
}
```

---

## 11. League Table

**Endpoint:** `?task=tabledata&league={league_id}`
**Alternative:** `?task=tabledata2&league={league_id}` (same format)

```json
{
  "success": 1,
  "results": {
    "season": {
      "sport_id": "1",
      "start_time": "1753401600",
      "end_time": "1779148799",
      "has_topgoals": "1",
      "has_leaguetable": "1",
      "has_lineups": "1",
      "name": "Regionalliga North 25/26"
    },
    "overall": {
      "tables": [
        {
          "name": "Regionalliga Nord 25/26",
          "groupname": null,
          "currentround": "22",
          "maxrounds": "34",
          "rows": [
            {
              "pos": "1",
              "sort_pos": "1",
              "change": "0",
              "win": "15",
              "draw": "4",
              "loss": "2",
              "goalsfor": "66",
              "goalsagainst": "22",
              "points": "49",
              "pct": null,
              "goalDiffTotal": 44,
              "promotion": {
                "name": "Promotion",
                "shortname": "pro"
              },
              "team": {
                "id": "58284",
                "name": "СВ Меппен",
                "image_id": "5804",
                "cc": "de"
              }
            }
          ]
        }
      ]
    }
  }
}
```

**Promotion/Relegation indicators:**
- `promotion.shortname = "pro"` - Promotion zone
- `promotion.shortname = "rel"` - Relegation zone
- `promotion.shortname = "play"` - Playoff zone

---

## 12. League Info (Top Scorers)

**Endpoint:** `?task=leagueinfodata&league={league_id}`

```json
{
  "success": 1,
  "results": {
    "topgoals": [
      {
        "goal_points": "19",
        "goals": "19",
        "penalties": "3",
        "matches": "21",
        "minutes_played": "1618",
        "substituted_in": "0",
        "player": {
          "id": "1021727",
          "name": "Julian Ulbricht",
          "cc": "de"
        },
        "team": {
          "id": "58284",
          "name": "СВ Меппен",
          "image_id": "5804",
          "cc": "de"
        }
      }
    ],
    "topassists": [...],
    "topcards": [...]
  }
}
```

---

## 13. Squad Data

**Endpoint:** `?task=squaddata&team={team_id}`

```json
{
  "success": 1,
  "results": [
    {
      "id": "1021727",
      "name": "Julian Ulbricht",
      "cc": "de",
      "birthdate": "1999-06-16",
      "position": "Forward",
      "height": "185",
      "weight": "0",
      "foot": "Right",
      "marketvalue": "0",
      "shirtnumber": null,
      "membersince": "1751328000"
    },
    {
      "id": "768780",
      "name": "Эрсин Зехир",
      "cc": "de",
      "birthdate": "1998-01-15",
      "position": "Midfielder",
      "height": "183",
      "weight": "0",
      "foot": "Right",
      "marketvalue": "0",
      "shirtnumber": "6",
      "membersince": "1751328000"
    }
  ]
}
```

**Position values:** `Goalkeeper`, `Defender`, `Midfielder`, `Forward`
**Foot values:** `Right`, `Left`, `Both`

---

## 14. Player Data

**Endpoint:** `?task=playerdata&player={player_id}`

```json
{
  "success": 1,
  "results": {
    "player": {
      "id": "1021727",
      "name": "Julian Ulbricht",
      "cc": "de",
      "birthdate": "1999-06-16",
      "position": "Forward",
      "height": "185",
      "weight": "0",
      "foot": "Right",
      "marketvalue": "0"
    },
    "transfers": [
      {
        "start": "1467331200",
        "end": "1530316800",
        "type_id": "1",
        "active": "0",
        "team": {
          "id": "10194",
          "name": "Гамбург U19",
          "image_id": "43695",
          "cc": "de"
        }
      },
      {
        "start": "1751328000",
        "end": "0",
        "type_id": "1",
        "active": "1",
        "team": {
          "id": "58284",
          "name": "СВ Меппен",
          "image_id": "5804",
          "cc": "de"
        }
      }
    ],
    "statistics": [...]
  }
}
```

**Transfer type_id values:**
- `1` = Permanent transfer
- `8` = Loan

---

## 15. Lineup Data

**Endpoint:** `?task=lineupdata&game_id={game_id}`
**Note:** Only available for matches with `has_lineup=1`

```json
{
  "success": 1,
  "results": {
    "home": {
      "startinglineup": [
        {
          "player": {
            "id": "123456",
            "name": "Player Name",
            "cc": "en"
          },
          "pos": "Goalkeeper",
          "shirtnumber": "1"
        }
      ],
      "substitutes": [
        {
          "player": {
            "id": "234567",
            "name": "Sub Player",
            "cc": "en"
          },
          "pos": "Defender",
          "shirtnumber": "15"
        }
      ]
    },
    "away": {
      "startinglineup": [...],
      "substitutes": [...]
    }
  }
}
```

**Note:** Returns empty array `[]` if lineup not available.

---

## 16. Paginated Endpoints

### Pre-Match Paginated

**Endpoint:** `?task=predatapage&sport={sport}&day={day}&p={page}`
**Note:** 50 results per page

```json
{
  "time_request": 0.33,
  "date_games": "24.12.2025",
  "games_pre": [
    {
      "game_id": "11172898",
      "time": "1766568000",
      "time_status": "0",
      "league": {
        "name": "Esoccer Adriatic League - 10 мин.",
        "id": "33440"
      },
      "home": {
        "name": "Italy (Samuel) Esports",
        "id": "862057",
        "image_id": "1015945"
      },
      "away": {
        "name": "Germany (Mateo) Esports",
        "id": "1026732",
        "image_id": "1164631"
      },
      "bet365_id": "0"
    }
  ]
}
```

### Finished Paginated

**Endpoint:** `?task=enddatapage&sport={sport}&day={day}&p={page}`

Same structure as `enddata` but paginated.

---

## Common Fields Reference

### Time Status

| Value | Meaning |
|-------|---------|
| `0` | Scheduled (not started) |
| `1` | In-play (1st half/period) |
| `2` | In-play (2nd half/period) |
| `3` | Finished |
| `4` | Postponed/Cancelled |

### Sport IDs

| ID | Sport |
|----|-------|
| `1` | Soccer |
| `2` | Tennis |
| `3` | Basketball |
| `4` | Ice Hockey |
| `5` | Volleyball |
| `6` | Handball |

### Image URLs

Team/player images can be accessed at:
```
https://bookiesapi.com/images/{image_id}.png
```

---

## Rate Limits

- **Hourly:** 25,000 requests
- **Monthly:** 18,000,000 requests

The API returns remaining request count in `remain_requests` field.

---

*Generated from Bookies API on 2024-12-24*
