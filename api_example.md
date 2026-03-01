# Bookies API - Response Examples

Documentation for actual API responses from bookiesapi.com

## API Details

- **Base URL**: `https://bookiesapi.com/api/get.php`
- **Authentication**: Query parameters `login` and `token`
- **Username**: `gogowo`
- **API Key**: `04557-7NCl2SWs9DPQY33`

## Rate Limits

- **Monthly allocation**: 18,000,000 requests
- **Hourly limit**: 25,000 requests maximum
- **Per request tracking**: Shown in `remain_requests` field

---

## 1. Live Soccer Data

**Endpoint**: `task=livedata&sport=soccer`

**Response Structure**:
```json
{
  "time_request": 0.6183052062988281,
  "capacity_requests": "1000",
  "remain_requests": 999,
  "last_time_your_key": "27.12.2025 16:17:10",
  "games_live": [
    {
      "game_id": "10294039",
      "time": "1766331900",
      "time_status": "1",
      "league": {
        "name": "Нидерланды - Эредивизи - Женщины",
        "cc": "nl",
        "id": "22042"
      },
      "home": {
        "name": "Херенвен (Ж)",
        "id": "1185272",
        "image_id": "178258",
        "cc": "nl"
      },
      "away": {
        "name": "ФК Утрехт (Ж)",
        "id": "1178154",
        "image_id": "1028817",
        "cc": ""
      },
      "timer": "93:31",
      "score": "1:2",
      "bet365_id": "185882432"
    }
  ]
}
```

**Field Descriptions**:
- `game_id`: Unique match identifier
- `time`: Unix timestamp of match start
- `time_status`: Match status (1 = in progress)
- `timer`: Current match time (e.g., "93:31")
- `score`: Current score "home:away"
- `league.name`: League name (may be in Russian/local language)
- `league.cc`: Country code
- `league.id`: League identifier
- `home/away.name`: Team names
- `home/away.id`: Team identifiers
- `home/away.image_id`: Team logo identifier
- `home/away.cc`: Team country code
- `bet365_id`: Bet365 reference ID

---

## 2. Live Tennis Data

**Endpoint**: `task=livedata&sport=tennis`

**Response Structure**:
```json
{
  "time_request": 0.5234,
  "capacity_requests": "1000",
  "remain_requests": 997,
  "last_time_your_key": "27.12.2025 16:20:15",
  "games_live": [
    {
      "game_id": "11161354",
      "time": "1766328000",
      "time_status": "1",
      "league": {
        "name": "ITF M15 Монастир",
        "cc": "",
        "id": "13828"
      },
      "home": {
        "name": "Сириль Вандермерш",
        "id": "191928",
        "image_id": "0",
        "cc": "fr"
      },
      "away": {
        "name": "Лука Веденманн",
        "id": "783441",
        "image_id": "0",
        "cc": "de"
      },
      "timer": "0:00",
      "score": "2:6,6:4,1:",
      "bet365_id": "186790739"
    }
  ]
}
```

**Tennis-Specific Fields**:
- `score`: Set scores separated by commas (e.g., "2:6,6:4,1:" = first set 2-6, second set 6-4, third set in progress 1-0)
- `timer`: Usually "0:00" for tennis (not time-based)
- `home/away`: Individual player names (not teams)

---

## 3. Live Soccer Statistics

**Endpoint**: `task=livedatasoccerstats`

**Notes**: Returns detailed match statistics when available. Currently returns empty array when no matches have detailed stats:

```json
{
  "time_request": 0.4123,
  "capacity_requests": "1000",
  "remain_requests": 996,
  "games_live": []
}
```

**Expected Fields** (when data is available):
- Possession percentages
- Shots on/off target
- Corners
- Yellow/red cards
- Dangerous attacks
- Other live statistics

---

## 4. Team Logo Images

**Photo Data**: Use `image_id` from team data to fetch logos

**Endpoint**: `task=photodata&team_id={image_id}`

Example: Team with `image_id: "178258"` → fetch logo via photodata endpoint

---

## Available Sports

Based on API documentation, supported sports include:
- `soccer` (football)
- `tennis`
- `basketball`
- `hockey`
- `volleyball`
- `handball`
- `baseball`
- `american-football`
- And more...

---

## Important Notes

1. **Language**: Team and league names are often in Russian/Cyrillic. May need translation layer.
2. **Timestamps**: Unix timestamps in seconds
3. **Country Codes**: ISO 2-letter codes (e.g., "nl" = Netherlands, "fr" = France)
4. **Score Format**:
   - Soccer: "home:away" (e.g., "1:2")
   - Tennis: "set1,set2,set3" with each set as "player1:player2"
5. **Image IDs**: Use "0" to indicate no image available
6. **Empty Responses**: Some endpoints return empty when no data is currently available

---

## Recommended Polling Strategy

Based on the API structure:

| Endpoint | Poll Interval | Priority | TTL |
|----------|--------------|----------|-----|
| `livedata&sport=soccer` | 1 second | High | 5s |
| `livedata&sport=tennis` | 2 seconds | High | 10s |
| `livedatasoccerstats` | 5 seconds | Medium | 15s |
| `predata` | 30 seconds | Low | 5min |
| `enddata` | 60 seconds | Low | 1hour |

---

## Next Steps for Integration

1. Create parser functions to normalize data
2. Handle Cyrillic/Russian text (keep as-is or translate?)
3. Parse scores properly for different sports
4. Fetch team logos using `image_id`
5. Map `time_status` values (1 = live, need to document others)
6. Handle empty responses gracefully
