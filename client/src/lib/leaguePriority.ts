const LEAGUE_ID_PRIORITY: Record<string, number> = {
  // Категория 1 — Главные международные клубные турниры (10-16)
  '1040': 10,                    // UEFA Champions League
  '1067': 11,                    // UEFA Europa League
  '34541': 12,                   // UEFA Conference League
  '1102': 13,                    // CAF Champions League
  '1131': 14,                    // CAF Confederation Cup
  '32482': 15,                   // Copa Libertadores
  '445': 16,                     // Copa Sudamericana

  // Категория 2 — Топ-5 + сильнейшие европейские лиги 1-го дивизиона (20-28)
  '153': 20,                     // Russian Premier League
  '94': 21,                      // Premier League (England)
  '38223': 22,                   // LaLiga (Spain)
  '123': 23,                     // Bundesliga (Germany)
  '199': 24,                     // Serie A (Italy)
  '99': 25,                      // Ligue 1 (France)
  '66': 26,                      // Eredivisie (Netherlands)
  '172': 27,                     // Liga Portugal (Portugal)
  '95': 28,                      // Belgian Pro League (Belgium)

  // Категория 3 — Другие заметные европейские лиги 1-го дивизиона (30-44)
  '901': 30,                     // Scottish Premiership
  '39111': 31,                   // Süper Lig (Turkey)
  '49': 32,                      // Superliga (Denmark)
  '74': 33,                      // Super League (Switzerland)
  '166': 34, '1740': 34,        // Austrian Bundesliga
  '125': 35,                     // Ekstraklasa (Poland)
  '39163': 36,                   // Czech Chance Liga
  '30613': 37, '30719': 37,     // Croatian HNL
  '175': 38,                     // Serbian SuperLiga
  '910': 39,                     // Greek Super League
  '2780': 40,                    // Romanian Superliga
  '203': 41,                     // Bulgarian efbet League
  '230': 42,                     // Israeli Ligat ha'Al
  '921': 43,                     // Norwegian Eliteserien
  // Swedish Allsvenskan — matched by country code 'se'

  // Категория 4 — Вторые дивизионы топ-стран (50-61)
  '880': 50,                     // Championship (England)
  '221': 51,                     // LaLiga 2 (Spain)
  '72': 52,                      // 2. Bundesliga (Germany)
  '190': 53,                     // Serie B (Italy)
  '876': 54,                     // Ligue 2 (France)
  '21843': 55,                   // Eerste Divisie (Netherlands)
  '527': 56,                     // Challenger Pro League (Belgium)
  '916': 57,                     // Scottish Championship
  '39135': 58,                   // 1. Lig (Turkey)
  '103': 60,                     // Swiss Challenge League
  '63': 61,                      // Liga Portugal 2

  // Категория 5 — Третьи и четвёртые дивизионы топ-стран (70-76)
  '587': 70,                     // League One (England)
  '39645': 71,                   // 3. Liga (Germany)
  '170': 72, '620': 72, '171': 72, // Serie C (Italy)
  '26931': 73, '26932': 73,     // Primera RFEF (Spain)
  '523': 74,                     // National (France)
  '611': 75,                     // League Two (England)
  '27023': 76, '27027': 76,     // Segunda RFEF (Spain)

  // Категория 6 — Южноамериканские топ-лиги (80-87)
  '155': 80,                     // Brazilian Serie A
  '26549': 81,                   // Argentine Liga Profesional
  '254': 82,                     // Colombian Primera A
  '39728': 83,                   // Chilean Primera División
  '243': 84,                     // Uruguayan Primera División
  '257': 85,                     // Paraguayan Primera División
  '34422': 86,                   // Peruvian Liga 1
  '34423': 87,                   // Ecuadorian Serie A

  // Категория 7 — Остальные лиги мира (90-99)
  '34172': 90,                   // Saudi Pro League
  '242': 91,                     // MLS (USA)
  '895': 92,                     // J1 League (Japan)
  '8910': 93,                    // K League 1 (South Korea)
  '1727': 94,                    // A-League (Australia)
  '1559': 95,                    // Indian Super League
  '18859': 97,                   // Greek Super League 2
  '1090': 98,                    // Slovak Nike Liga
  '174': 99,                     // Slovenian Prva liga

  // Кубки (100-120)
  '2481': 100,                   // FA Cup (England)
  '1280': 101,                   // Greek Cup
  '3832': 102,                   // Bulgarian Cup
  '1025': 103, '1492': 103,     // Romanian Cup
  '3026': 104,                   // Serbian Cup
  '1240': 105, '1469': 105,     // Croatian Cup
  '1503': 106,                   // Israeli Cup
  '1288': 107,                   // Norwegian Cup
  '785': 108,                    // Swedish Cup
  '32373': 110,                  // Liga MX (Mexico)
  '78': 115,                     // Premier League 2 (England)
  '317': 116,                    // National League (England)
  '318': 117, '320': 117,       // National League North/South
  '1018': 120,                   // UEFA Youth League

  // Женские / Молодёжные / Резервные лиги (300+)
  '165': 300,                    // England Women's Super League
  '41518': 301,                  // England FA WSL 2
  '84': 302,                     // Scotland Women's Premiership
  '26206': 303,                  // Scotland Women's Premiership 2
  '667': 304,                    // Scotland FA Cup Women
  '4985': 305,                   // England FA Cup Women
  '6656': 306,                   // Wales Premier League Women
  '39727': 307,                  // GB SLB Cup Women
  '38800': 308,                  // GB SLB Women
  '35292': 309,                  // England National Premier League Women
  '591': 310,                    // Germany Bundesliga Women
  '664': 311,                    // Germany Bundesliga II Women
  '521': 312,                    // Belgium Super League Women
  '1126': 313,                   // Belgium 1st Div Women
  '663': 314,                    // Austria Liga 1 Women
  '8126': 315,                   // Austria Championship Women
  '38813': 316,                  // Austria Women's League 2
  '37068': 317,                  // Brazil Serie A1 Women
  '28246': 318,                  // Australia A-League Women
  '1542': 319,                   // Russia Premier League Women
  '2336': 320,                   // Greece Super League Women
  '1978': 321,                   // Greece A1 Women
  '122': 322,                    // Slovakia Liga I Women
  '5100': 323,                   // Croatia Prva Liga Women
  '2872': 324,                   // Romania Liga 1 Women
  '659': 325,                    // Hungary NB I Women
  '1774': 326,                   // Hungary A Div Women
  '4748': 327,                   // Argentina LLF Women
  '30979': 328,                  // Spain Federacion Segunda Women
  '30854': 350,                  // England PL Cup U21
  '30658': 351,                  // England Development League 2
  '28': 352,                     // Germany Bundesliga U19
  '450': 353,                    // Brazil Liga U20
  '32862': 354,                  // Brazil Serie A U20
  '567': 355,                    // Hungary 1st Div U19
  '20': 356,                     // Slovakia Youth League
  '38035': 357,                  // Mexico Liga MX U19
  '37741': 358,                  // Mexico Liga MX U19 Women
  '40953': 359,                  // Mexico Liga U21
  '11972': 360,                  // Greece Super League U19
  '21332': 361,                  // Greece Super League 2 U19
  '874': 370,                    // Belgium Reserve League
  '5085': 371,                   // Austria Cup Women
};

const COUNTRY_PRIORITY: Record<string, number> = {
  'ru': 200, 'gb': 201, 'es': 202, 'de': 203, 'it': 204, 'fr': 205,
  'nl': 206, 'pt': 207, 'be': 208,
  'sc': 210, 'tr': 211, 'dk': 212, 'ch': 213, 'at': 214, 'pl': 215, 'cz': 216,
  'hr': 217, 'rs': 218, 'gr': 219, 'ro': 220, 'bg': 221,
  'il': 222, 'no': 223, 'se': 224, 'sk': 225, 'si': 226,
  'br': 230, 'ar': 231, 'co': 232, 'cl': 233, 'uy': 234,
  'py': 235, 'pe': 236, 'ec': 237,
  'sa': 240, 'us': 241, 'jp': 242, 'kr': 243, 'au': 244, 'in': 245, 'cn': 246,
  'mx': 250, 'ua': 260,
  'hu': 261, 'fi': 262, 'cy': 263,
  'kz': 270, 'by': 271, 'am': 272, 'ge': 273, 'az': 274, 'uz': 275,
  'ae': 280, 'qa': 281, 'ir': 282,
  'th': 283, 'id': 284,
  'eg': 285, 'ma': 286, 'tn': 287, 'dz': 288,
  'ng': 289, 'gh': 290, 'ke': 291, 'za': 292,
  'is': 293, 'ba': 294, 'md': 295,
  'lv': 296, 'lt': 297, 'ee': 298,
  'al': 299, 'me': 299, 'xk': 299,
  've': 299, 'bo': 299, 'cr': 299, 'hn': 299,
  'my': 299, 'vn': 299, 'sg': 299,
};

const DEFAULT_PRIORITY = 500;

const WOMEN_YOUTH_PATTERNS = [
  /женщин/i, /женск/i, /women/i,
  /\bu[- ]?1[3-9]\b/i, /\bu[- ]?2[0-3]\b/i,
  /молодёж/i, /юнош/i, /юношеск/i, /youth/i,
  /резерв/i, /reserv/i,
  /развити/i, /девелопмент/i, /development/i,
  /\bвсл\b/i, /\bwsl\b/i,
  /\bjunior/i,
];

function isWomenOrYouth(name: string): boolean {
  return WOMEN_YOUTH_PATTERNS.some(p => p.test(name));
}

export function getLeaguePriority(leagueName: string, country: string, leagueId?: string): number {
  if (leagueId && LEAGUE_ID_PRIORITY[leagueId] !== undefined) {
    return LEAGUE_ID_PRIORITY[leagueId];
  }

  if (isWomenOrYouth(leagueName)) {
    return 300;
  }

  const countryL = (country || '').toLowerCase().trim();

  if (COUNTRY_PRIORITY[countryL] !== undefined) {
    return COUNTRY_PRIORITY[countryL] + 0.5;
  }

  return DEFAULT_PRIORITY;
}

export function sortLeagueGroups<T extends { name: string; country: string; id?: string }>(groups: T[]): T[] {
  return [...groups].sort((a, b) => {
    const pa = getLeaguePriority(a.name, a.country || '', a.id);
    const pb = getLeaguePriority(b.name, b.country || '', b.id);
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name);
  });
}
