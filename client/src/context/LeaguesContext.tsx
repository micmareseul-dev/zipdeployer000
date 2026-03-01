import React, { createContext, useContext, useState, ReactNode, useEffect, useMemo } from 'react';

export interface League {
  id: string;
  name: string;
  country: string;
  logo?: string;
  flag?: string;
}

interface LeaguesByCountry {
  [country: string]: League[];
}

interface LeaguesContextType {
  leagues: League[];
  leaguesByCountry: LeaguesByCountry;
  countriesWithLeagues: Set<string>;
  isLoading: boolean;
  getLeaguesForCountry: (countryName: string) => League[];
  hasLeaguesForCountry: (countryName: string) => boolean;
}

const LeaguesContext = createContext<LeaguesContextType | undefined>(undefined);

// Map country codes to Russian names (matching Sidebar's allCountries)
const COUNTRY_CODE_TO_NAME: Record<string, string> = {
  'au': 'Австралия',
  'at': 'Австрия',
  'az': 'Азербайджан',
  'al': 'Албания',
  'dz': 'Алжир',
  'gb-eng': 'Англия',
  'gb': 'Англия',
  'en': 'Англия',
  'gb-sct': 'Шотландия',
  'gb-wls': 'Уэльс',
  'gb-nir': 'Северная Ирландия',
  'ao': 'Ангола',
  'ad': 'Андорра',
  'ar': 'Аргентина',
  'bb': 'Барбадос',
  'am': 'Армения',
  'aw': 'Аруба',
  'bd': 'Бангладеш',
  'bh': 'Бахрейн',
  'by': 'Беларусь',
  'be': 'Бельгия',
  'bg': 'Болгария',
  'bw': 'Ботсвана',
  'bo': 'Боливия',
  'ba': 'Босния и Герцеговина',
  'br': 'Бразилия',
  'bi': 'Бурунди',
  'bf': 'Буркина-Фасо',
  'hu': 'Венгрия',
  've': 'Венесуэла',
  'vn': 'Вьетнам',
  'ga': 'Габон',
  'gh': 'Гана',
  'gt': 'Гватемала',
  'de': 'Германия',
  'hn': 'Гондурас',
  'hk': 'Гонконг',
  'gr': 'Греция',
  'ge': 'Грузия',
  'dk': 'Дания',
  'cd': 'ДР Конго',
  'eg': 'Египет',
  'zm': 'Замбия',
  'il': 'Израиль',
  'in': 'Индия',
  'id': 'Индонезия',
  'jo': 'Иордания',
  'iq': 'Ирак',
  'ir': 'Иран',
  'ie': 'Ирландия',
  'is': 'Исландия',
  'es': 'Испания',
  'it': 'Италия',
  'kz': 'Казахстан',
  'cm': 'Камерун',
  'ca': 'Канада',
  'qa': 'Катар',
  'cy': 'Кипр',
  'cn': 'Китай',
  'co': 'Колумбия',
  'cr': 'Коста-Рика',
  'ci': 'Кот-д\'Ивуар',
  'kw': 'Кувейт',
  'lv': 'Латвия',
  'lt': 'Литва',
  'lu': 'Люксембург',
  'my': 'Малайзия',
  'ml': 'Мали',
  'mt': 'Мальта',
  'ma': 'Марокко',
  'mx': 'Мексика',
  'md': 'Молдова',
  'mm': 'Мьянма',
  'ng': 'Нигерия',
  'nl': 'Нидерланды',
  'ni': 'Никарагуа',
  'nz': 'Новая Зеландия',
  'no': 'Норвегия',
  'ae': 'ОАЭ',
  'om': 'Оман',
  'pk': 'Пакистан',
  'ps': 'Палестина',
  'pa': 'Панама',
  'py': 'Парагвай',
  'pe': 'Перу',
  'pl': 'Польша',
  'pt': 'Португалия',
  'ru': 'Россия',
  'ro': 'Румыния',
  'sv': 'Сальвадор',
  'sm': 'Сан-Марино',
  'sa': 'Саудовская Аравия',
  'mk': 'Северная Македония',
  'sn': 'Сенегал',
  'rs': 'Сербия',
  'sg': 'Сингапур',
  'sy': 'Сирия',
  'sk': 'Словакия',
  'si': 'Словения',
  'us': 'США',
  'tj': 'Таджикистан',
  'th': 'Таиланд',
  'tz': 'Танзания',
  'tn': 'Тунис',
  'tr': 'Турция',
  'ug': 'Уганда',
  'uz': 'Узбекистан',
  'ua': 'Украина',
  'uy': 'Уругвай',
  'fo': 'Фарерские острова',
  'ph': 'Филиппины',
  'fi': 'Финляндия',
  'fr': 'Франция',
  'hr': 'Хорватия',
  'me': 'Черногория',
  'cz': 'Чехия',
  'cl': 'Чили',
  'ch': 'Швейцария',
  'se': 'Швеция',
  'ec': 'Эквадор',
  'ee': 'Эстония',
  'et': 'Эфиопия',
  'za': 'ЮАР',
  'kr': 'Южная Корея',
  'jm': 'Ямайка',
  'jp': 'Япония',
  'bz': 'Белиз',
  'do': 'Доминиканская Республика',
  'fj': 'Фиджи',
  'gm': 'Гамбия',
  'gi': 'Гибралтар',
  'ke': 'Кения',
  'kh': 'Камбоджа',
  'kn': 'Сент-Китс и Невис',
  'lb': 'Ливан',
  'lr': 'Либерия',
  'mo': 'Макао',
  'mr': 'Мавритания',
  'na': 'Намибия',
  'ne': 'Нигер',
  'np': 'Непал',
  'rw': 'Руанда',
  'sc': 'Сейшельские острова',
  'sl': 'Сьерра-Леоне',
  'sr': 'Суринам',
  'tw': 'Тайвань',
  'xk': 'Косово',
  'eu': 'Европа',
};

const COUNTRY_LEAGUE_ORDER: Record<string, RegExp[]> = {
  'Англия': [
    /^Премьер-лига$/i,
    /Чемпионшип/i,
    /^Лига 1$/i,
    /^Лига 2$/i,
    /^Национальная Лига$/i,
    /Национальная лига - Север/i,
    /Национальная лига - Юг/i,
    /Северная Премьер-лига|NPL/i,
    /Южная Премьер-лига/i,
    /Истмийский/i,
    /Северная лига/i,
    /Кубок Англии|Кубок ФА|FA Cup/i,
    /Кубок Лиги|EFL Cup|Carabao/i,
    /Суперкубок|Community Shield/i,
    /Трофей|Trophy/i,
    /Премьер-лига 2/i,
    /Лига развития/i,
    /Кубок Премьер-лиги/i,
    /ФА ВСЛ|WSL/i,
    /Матчи - Резерв/i,
    /Суперлига - Женщ/i,
    /Женщин|Women|Женская/i,
    /U\d|U1[0-9]|U2[0-3]/i,
  ],
  'Испания': [
    /^Ла Лига$|^LaLiga$/i,
    /Сегунда|^Ла Лига 2|LaLiga ?2/i,
    /Дивизион Примера|Primera.*RFEF/i,
    /Segunda.*RFEF/i,
    /Региональная лига/i,
    /Копа дель Рей|Copa del Rey|Кубок Короля/i,
    /Суперкубок/i,
    /Лига - Молодёжь|Молодеж/i,
    /Премьер-лига - Женщ|Лига.*Женщ|Женщ/i,
  ],
  'Италия': [
    /^Серия А$|^Serie A$/i,
    /Серия Б|Serie B/i,
    /Серия С|Serie C/i,
    /Кубок Италии|Coppa Italia|Коппа/i,
    /Суперкубок/i,
    /Серия D/i,
    /Примавера|Молодеж/i,
    /Женщ/i,
  ],
  'Германия': [
    /^Бундеслига$|^Бундеслига I$/i,
    /^2-я Бундеслига$|^Бундеслига II$/i,
    /^3-я лига$|^3\. лига$/i,
    /Региональная лига/i,
    /Оберлига/i,
    /ДФБ Покал|DFB.?Pokal|Кубок Германии/i,
    /Суперкубок/i,
    /Бундеслига - U19|U\d/i,
    /Бундеслига - Женщ|Женщ/i,
  ],
  'Франция': [
    /^Лига 1$/i,
    /^Лига 2$/i,
    /Национальная/i,
    /Кубок Франции|Coupe de France/i,
    /Кубок Лиги|Coupe de la Ligue/i,
    /Суперкубок|Trophée/i,
    /Женщ/i,
  ],
  'Нидерланды': [
    /Эредивизи(?!.*Женщ)/i,
    /Первый Дивизион|Eerste Divisie|Эрсте/i,
    /Кубок Нидерландов|KNVB/i,
    /Суперкубок/i,
    /Эредивизи.*Женщ|Женщ/i,
  ],
  'Португалия': [
    /Примейра|Liga Portugal(?! 2)|Primeira/i,
    /Лига Португалия 2|Liga Portugal 2|Segunda Liga/i,
    /Кубок Португалии|Taça/i,
    /Суперкубок/i,
    /Женщ/i,
  ],
  'Россия': [
    /^Премьер-лига$|РПЛ/i,
    /ФНЛ|Первая лига|FNL/i,
    /Вторая лига/i,
    /Кубок России/i,
    /Суперкубок/i,
    /Суперлига(?!.*Женщ)/i,
    /Премьер-лига - Женщ|Женщ/i,
  ],
  'Турция': [
    /^Суперлига$/i,
    /^1-я лига$/i,
    /^2 Лиг/i,
    /^3\.Лиг/i,
    /Кубок Турции|Кубок$/i,
    /Суперкубок/i,
    /Лига U19|U\d/i,
    /Лига - Женщ|Женщ/i,
  ],
  'Бельгия': [
    /Первый дивизион A|Высший Дивизион 1|Jupiler|Pro League/i,
    /Первый дивизион B|Challenger Pro/i,
    /Любительский дивизион/i,
    /Кубок Бельгии/i,
    /Суперкубок/i,
    /Суперлига.*Женщ|Дивизион.*Женщ|Женщ/i,
  ],
  'Шотландия': [
    /Премьершип(?!.*Женщ)/i,
    /Первая лига/i,
    /Вторая лига/i,
    /Лига Лоуленда/i,
    /Кубок ФА|Кубок Шотландии/i,
    /Лига Лоуленд - Кубок/i,
    /Премьер-лига.*Женщ|Премьер-лига 2.*Женщ|Женщ/i,
  ],
  'Уэльс': [
    /Премьер-лига/i,
    /Чемпионат Уэльса/i,
    /Кубок/i,
    /Женщ/i,
  ],
  'Северная Ирландия': [
    /Премьер-лига|Премьершип/i,
    /Чемпионат|Чемпионшип/i,
    /Второй Чемпионшип/i,
    /Кубок/i,
    /Лига резерва|Резерв/i,
    /Женщ/i,
  ],
  'Австрия': [
    /Бундеслига(?!.*Женщ)/i,
    /2-я лига/i,
    /Кубок Австрии/i,
    /Чемпионат.*Женщ|Лига.*Женщ|Женщ/i,
  ],
  'Швейцария': [
    /Суперлига/i,
    /Лига вызова|Challenge League|Челлендж/i,
    /Кубок Швейцарии/i,
    /Женщ/i,
  ],
  'Греция': [
    /Суперлига(?! 2)/i,
    /Суперлига 2/i,
    /Гамма Этники/i,
    /Кубок Греции/i,
    /Женщ/i,
  ],
  'Дания': [
    /Суперлига/i,
    /1\. Дивизион|Первый дивизион/i,
    /Кубок Дании/i,
    /Женщ/i,
  ],
  'Украина': [
    /Премьер-лига/i,
    /Первая лига/i,
    /Кубок Украины/i,
    /Высшая лига(?!.*Женщ)/i,
    /Высшая лига.*Женщ|Национальная лига.*Женщ|Женщ/i,
  ],
  'Польша': [
    /Экстракласса|Ekstraklasa/i,
    /1\. Лига|I Liga/i,
    /2\. Лига|II Liga/i,
    /Кубок Польши/i,
    /Суперкубок/i,
    /Женщ/i,
  ],
  'Чехия': [
    /^1-я лига$|Первая лига/i,
    /^2-я лига$/i,
    /Кубок Чехии/i,
    /Женщ/i,
  ],
  'Хорватия': [
    /1\. ХНЛ|HNL/i,
    /2\. ХНЛ/i,
    /Кубок Хорватии/i,
    /Женщ/i,
  ],
  'Сербия': [
    /Суперлига/i,
    /Первая лига/i,
    /Кубок Сербии/i,
    /Женщ/i,
  ],
  'Аргентина': [
    /^Ла Лига$|Лига Професиональ|Liga Profesional/i,
    /Примера Насьональ|Лига Насьонал|Nacional/i,
    /Торнео региональная/i,
    /Кубок Аргентины/i,
    /Ла Лига Проксимо/i,
    /Резерв/i,
    /Женщ/i,
  ],
  'Бразилия': [
    /^Серия A$/i,
    /Серия Б|Série B/i,
    /Серия С|Série C/i,
    /Чемпионат Паулиста(?! А[234])/i,
    /Чемпионат Гаушу/i,
    /Чемпионат Минейро/i,
    /Чемпионат Катариненсе/i,
    /Чемпионат Баияно/i,
    /Чемпионат Паранаэнсе/i,
    /Чемпионат Гояно/i,
    /Чемпионат Пернамбукано/i,
    /Чемпионат Сеаренсе/i,
    /Чемпионат/i,
    /Кампеонато|Campeonato/i,
    /Кубок Бразилии|Copa do Brasil/i,
    /Суперкубок/i,
    /Женщ/i,
  ],
  'США': [
    /^MLS$|^МЛС$/i,
    /USL|УСЛ/i,
    /Кубок США|US Open Cup/i,
    /Суперлига.*Женщ|Женщ/i,
  ],
  'Мексика': [
    /Лига MX|Liga MX/i,
    /Liga de Expansión|Аscenso/i,
    /Кубок Мексики/i,
    /Женщ/i,
  ],
  'Япония': [
    /J1|Джей-лига 1|J-League/i,
    /J2|Джей-лига 2/i,
    /J3|Джей-лига 3/i,
    /Кубок Японии/i,
    /Женщ/i,
  ],
  'Китай': [
    /Суперлига|Chinese Super League|CSL/i,
    /Лига 1|China League/i,
    /Кубок Китая/i,
    /Женщ/i,
  ],
  'Саудовская Аравия': [
    /Про-лига|Pro League|Профессиональная лига/i,
    /1-й дивизион|Первый дивизион/i,
    /2-й дивизион|Второй дивизион/i,
    /Кубок/i,
    /U21|U\d/i,
    /Премьер-лига - Женщ|Женщ/i,
  ],
  'Австралия': [
    /А-Лига(?!.*Женщ)|A-League(?!.*Women)/i,
    /НПЛ|NPL|Про Серия/i,
    /Кубок Австралии/i,
    /А-лига.*Женщ|Женщ/i,
  ],
  'Южная Корея': [
    /К-Лига(?! 2)|K League 1/i,
    /К-Лига 2|K League 2/i,
    /Кубок/i,
    /Женщ/i,
  ],
  'Норвегия': [
    /Элитесерьен|Eliteserien/i,
    /ОБОС|OBOS|1\. Дивизион/i,
    /Кубок Норвегии/i,
    /Женщ/i,
  ],
  'Швеция': [
    /Аллсвенскан|Allsvenskan/i,
    /Суперэттан|Superettan/i,
    /Кубок Швеции/i,
    /Женщ/i,
  ],
  'Финляндия': [
    /Вейккауслиига|Veikkausliiga/i,
    /Юккёнен|Ykkonen/i,
    /Кубок Финляндии/i,
    /Женщ/i,
  ],
  'Румыния': [
    /Суперлига|Liga 1/i,
    /^Лига 2$/i,
    /Кубок Румынии/i,
    /Женщ/i,
  ],
  'Венгрия': [
    /ОТП Банк Лига|NB I/i,
    /NB II|Второй дивизион/i,
    /Кубок Венгрии/i,
    /Женщ/i,
  ],
  'Болгария': [
    /Первая лига/i,
    /Вторая лига/i,
    /Кубок Болгарии/i,
    /Женщ/i,
  ],
  'Словакия': [
    /Суперлига|Фортуна лига/i,
    /2\. лига/i,
    /Кубок Словакии/i,
    /Женщ/i,
  ],
};

const GLOBAL_LEAGUE_FALLBACK: [RegExp, number][] = [
  [/Лига Чемпионов|Champions League/i, 1],
  [/Лига Европы|Europa League/i, 2],
  [/Лига Конференций|Conference League/i, 3],
  [/Чемпионат мира|World Cup|ФИФА/i, 1],
  [/Чемпионат Европы|Euro 20|EURO/i, 1],
  [/Копа Америка|Copa America/i, 1],
  [/Кубок Африки|Africa Cup|КАФ/i, 1],
  [/КОНКАКАФ|Кубок чемпионов/i, 2],
  [/Либертадорес/i, 2],
  [/Клубный чемпионат/i, 3],
  [/(?<!.*Женщ.*)Премьер-лига|(?<!.*Женщ.*)Премьершип/i, 10],
  [/(?<!.*Женщ.*)Суперлига/i, 11],
  [/(?<!.*Женщ.*)Про-?лига|Про-?Лига|Профессиональная/i, 11],
  [/Высший.*Дивизион|Первый дивизион A/i, 11],
  [/Экстракласса|Бундеслига|Эредивизи/i, 10],
  [/Первая лига|1-я лига|1\. Лига|Первый дивизион/i, 12],
  [/Чемпионшип|Championship/i, 12],
  [/Вторая лига|2-я лига|2\. Лига|Второй дивизион/i, 13],
  [/3-я лига|3\. Лига|Третья/i, 14],
  [/Региональная|Оберлига/i, 15],
  [/Любительский/i, 16],
  [/(?<!.*Женщ.*)Кубок(?!.*U\d)/i, 20],
  [/Суперкубок/i, 21],
  [/Трофей|Trophy/i, 22],
  [/Лига развития|Премьер-лига 2/i, 30],
  [/Резерв/i, 31],
  [/U\d|U1[0-9]|U2[0-3]|Юноши|Молодёжь|Молодеж|Примавера/i, 40],
  [/Женщин|Women|Женская|Женщ/i, 45],
  [/Товарищеск/i, 50],
];

function stripCountryPrefix(leagueName: string): string {
  const dashIdx = leagueName.indexOf(' - ');
  return dashIdx !== -1 ? leagueName.substring(dashIdx + 3) : leagueName;
}

function getLeaguePopularity(leagueName: string, countryName?: string): number {
  const stripped = stripCountryPrefix(leagueName);
  if (countryName && COUNTRY_LEAGUE_ORDER[countryName]) {
    const countryOrder = COUNTRY_LEAGUE_ORDER[countryName];
    for (let i = 0; i < countryOrder.length; i++) {
      if (countryOrder[i].test(stripped) || countryOrder[i].test(leagueName)) return i + 1;
    }
  }
  for (const [pattern, priority] of GLOBAL_LEAGUE_FALLBACK) {
    if (pattern.test(stripped) || pattern.test(leagueName)) return priority;
  }
  return 35;
}

// Normalize country name from API to match sidebar country names
function normalizeCountryName(apiCountry: string): string {
  // If it's already a known Russian name, return it
  const russianNames = Object.values(COUNTRY_CODE_TO_NAME);
  if (russianNames.includes(apiCountry)) {
    return apiCountry;
  }

  // Try to match by country code (API might return code or name)
  const lowerCountry = apiCountry.toLowerCase();
  if (COUNTRY_CODE_TO_NAME[lowerCountry]) {
    return COUNTRY_CODE_TO_NAME[lowerCountry];
  }

  // Return as-is if no match found
  return apiCountry;
}

export function LeaguesProvider({ children }: { children: ReactNode }) {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchLeagues = async () => {
      try {
        const response = await fetch('/api/leagues?limit=5000');
        const data = await response.json();

        if (data.success && data.data) {
          setLeagues(data.data);
        }
      } catch (error) {
        console.error('Error loading leagues:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchLeagues();

    // Refresh leagues periodically (every 5 minutes)
    const interval = setInterval(fetchLeagues, 300000);

    return () => clearInterval(interval);
  }, []);

  // Group leagues by normalized country name
  const leaguesByCountry = useMemo(() => {
    const grouped: LeaguesByCountry = {};

    leagues.forEach(league => {
      if (!league.country) return;

      let normalizedCountry = normalizeCountryName(league.country);

      if (league.country === 'gb' || league.country === 'GB') {
        if (/^Шотландия\s*-/i.test(league.name)) {
          normalizedCountry = 'Шотландия';
        } else if (/^Уэльс\s*-|Чемпионат Уэльса/i.test(league.name)) {
          normalizedCountry = 'Уэльс';
        } else if (/^Северная Ирландия\s*-/i.test(league.name)) {
          normalizedCountry = 'Северная Ирландия';
        } else if (/^Великобритания\s*-|^Британск/i.test(league.name)) {
          normalizedCountry = 'Великобритания';
        }
      }

      if (!grouped[normalizedCountry]) {
        grouped[normalizedCountry] = [];
      }

      // Avoid duplicates
      if (!grouped[normalizedCountry].some(l => l.id === league.id)) {
        grouped[normalizedCountry].push(league);
      }
    });

    Object.keys(grouped).forEach(country => {
      grouped[country].sort((a, b) => {
        const prioA = getLeaguePopularity(a.name, country);
        const prioB = getLeaguePopularity(b.name, country);
        if (prioA !== prioB) return prioA - prioB;
        return a.name.localeCompare(b.name, 'ru');
      });
    });

    return grouped;
  }, [leagues]);

  // Set of countries that have leagues
  const countriesWithLeagues = useMemo(() => {
    return new Set(Object.keys(leaguesByCountry));
  }, [leaguesByCountry]);

  const getLeaguesForCountry = (countryName: string): League[] => {
    return leaguesByCountry[countryName] || [];
  };

  const hasLeaguesForCountry = (countryName: string): boolean => {
    return countriesWithLeagues.has(countryName);
  };

  return (
    <LeaguesContext.Provider value={{
      leagues,
      leaguesByCountry,
      countriesWithLeagues,
      isLoading,
      getLeaguesForCountry,
      hasLeaguesForCountry,
    }}>
      {children}
    </LeaguesContext.Provider>
  );
}

export function useLeagues() {
  const context = useContext(LeaguesContext);
  if (context === undefined) {
    throw new Error('useLeagues must be used within a LeaguesProvider');
  }
  return context;
}
