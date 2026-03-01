const ISO_TO_COUNTRY: Record<string, string> = {
  'eu': 'UEFA',
  'gb': 'Англия',
  'es': 'Испания',
  'it': 'Италия',
  'de': 'Германия',
  'fr': 'Франция',
  'pt': 'Португалия',
  'nl': 'Нидерланды',
  'be': 'Бельгия',
  'tr': 'Турция',
  'ru': 'Россия',
  'ua': 'Украина',
  'pl': 'Польша',
  'cz': 'Чехия',
  'at': 'Австрия',
  'ch': 'Швейцария',
  'dk': 'Дания',
  'se': 'Швеция',
  'no': 'Норвегия',
  'fi': 'Финляндия',
  'gr': 'Греция',
  'ro': 'Румыния',
  'hr': 'Хорватия',
  'rs': 'Сербия',
  'bg': 'Болгария',
  'hu': 'Венгрия',
  'sk': 'Словакия',
  'si': 'Словения',
  'ba': 'Босния и Герцеговина',
  'me': 'Черногория',
  'al': 'Албания',
  'xk': 'Косово',
  'mk': 'Северная Македония',
  'md': 'Молдова',
  'cy': 'Кипр',
  'is': 'Исландия',
  'ie': 'Ирландия',
  'il': 'Израиль',
  'lv': 'Латвия',
  'lt': 'Литва',
  'ee': 'Эстония',
  'by': 'Беларусь',
  'kz': 'Казахстан',
  'uz': 'Узбекистан',
  'am': 'Армения',
  'ge': 'Грузия',
  'az': 'Азербайджан',
  'br': 'Бразилия',
  'ar': 'Аргентина',
  'co': 'Колумбия',
  'uy': 'Уругвай',
  'cl': 'Чили',
  'py': 'Парагвай',
  'pe': 'Перу',
  'ec': 'Эквадор',
  've': 'Венесуэла',
  'bo': 'Боливия',
  'mx': 'Мексика',
  'us': 'США',
  'ca': 'Канада',
  'cr': 'Коста-Рика',
  'hn': 'Гондурас',
  'gt': 'Гватемала',
  'sv': 'Сальвадор',
  'jm': 'Ямайка',
  'pa': 'Панама',
  'jp': 'Япония',
  'kr': 'Южная Корея',
  'cn': 'Китай',
  'au': 'Австралия',
  'nz': 'Новая Зеландия',
  'th': 'Таиланд',
  'in': 'Индия',
  'id': 'Индонезия',
  'my': 'Малайзия',
  'vn': 'Вьетнам',
  'sg': 'Сингапур',
  'sa': 'Саудовская Аравия',
  'ae': 'ОАЭ',
  'qa': 'Катар',
  'ir': 'Иран',
  'iq': 'Ирак',
  'bh': 'Бахрейн',
  'kw': 'Кувейт',
  'om': 'Оман',
  'lb': 'Ливан',
  'jo': 'Иордания',
  'eg': 'Египет',
  'ma': 'Марокко',
  'tn': 'Тунис',
  'dz': 'Алжир',
  'ng': 'Нигерия',
  'gh': 'Гана',
  'ke': 'Кения',
  'za': 'ЮАР',
  'sn': 'Сенегал',
  'cm': 'Камерун',
  'ci': 'Кот-д\'Ивуар',
  'tz': 'Танзания',
  'ug': 'Уганда',
  'et': 'Эфиопия',
  'ao': 'Ангола',
  'zm': 'Замбия',
  'zw': 'Зимбабве',
  'bf': 'Буркина-Фасо',
  'lr': 'Либерия',
  'kh': 'Камбоджа',
  'hk': 'Гонконг',
  'ph': 'Филиппины',
  'mm': 'Мьянма',
  'tw': 'Тайвань',
};

const COUNTRY_PREFIXES = [
  'Англия', 'Испания', 'Италия', 'Германия', 'Франция', 'Португалия',
  'Нидерланды', 'Бельгия', 'Турция', 'Россия', 'Украина', 'Польша',
  'Чехия', 'Австрия', 'Швейцария', 'Дания', 'Швеция', 'Норвегия',
  'Финляндия', 'Греция', 'Румыния', 'Хорватия', 'Сербия', 'Болгария',
  'Венгрия', 'Словакия', 'Словения', 'Босния и Герцеговина', 'Черногория',
  'Албания', 'Косово', 'Северная Македония', 'Молдова', 'Кипр', 'Исландия',
  'Ирландия', 'Израиль', 'Латвия', 'Литва', 'Эстония', 'Беларусь',
  'Казахстан', 'Узбекистан', 'Армения', 'Грузия', 'Азербайджан',
  'Бразилия', 'Аргентина', 'Колумбия', 'Уругвай', 'Чили', 'Парагвай',
  'Перу', 'Эквадор', 'Венесуэла', 'Боливия', 'Мексика', 'США', 'Канада',
  'Коста-Рика', 'Гондурас', 'Гватемала', 'Сальвадор', 'Ямайка', 'Панама',
  'Япония', 'Южная Корея', 'Китай', 'Австралия', 'Новая Зеландия',
  'Таиланд', 'Индия', 'Индонезия', 'Малайзия', 'Вьетнам', 'Сингапур',
  'Саудовская Аравия', 'ОАЭ', 'Катар', 'Иран', 'Ирак', 'Бахрейн',
  'Кувейт', 'Оман', 'Ливан', 'Иордания', 'Египет', 'Марокко', 'Тунис',
  'Алжир', 'Нигерия', 'Гана', 'Кения', 'ЮАР', 'Сенегал', 'Камерун',
  'Кот-д\'Ивуар', 'Танзания', 'Уганда', 'Эфиопия', 'Ангола', 'Замбия',
  'Зимбабве', 'Буркина-Фасо', 'Либерия', 'Камбоджа', 'Гонконг',
  'Филиппины', 'Мьянма', 'Тайвань', 'Шотландия', 'Уэльс', 'Северная Ирландия',
].sort((a, b) => b.length - a.length);

export function getCountryName(isoCode: string): string {
  return ISO_TO_COUNTRY[isoCode.toLowerCase()] || isoCode.toUpperCase();
}

const TOURNAMENT_NAME_RU: Record<string, string> = {
  'Champions League': 'Лига чемпионов',
  'Europa League': 'Лига Европы',
  'Europa Conference League': 'Лига конференций',
  'Premier League': 'Премьер-лига',
  'La Liga': 'Ла Лига',
  'Serie A': 'Серия А',
  'Bundesliga': 'Бундеслига',
  'Ligue 1': 'Лига 1',
  'Eredivisie': 'Эредивизие',
  'Liga Portugal': 'Лига Португалии',
  'Championship': 'Чемпионшип',
  'Super Lig': 'Суперлига',
  'Brasileirão': 'Бразилейран',
  'MLS': 'МЛС',
  'World Cup': 'Чемпионат мира',
  'Euro': 'Чемпионат Европы',
  'Nations League': 'Лига наций',
  'FA Cup': 'Кубок Англии',
  'Copa del Rey': 'Кубок Испании',
  'DFB Pokal': 'Кубок Германии',
  'Coppa Italia': 'Кубок Италии',
  'Coupe de France': 'Кубок Франции',
  'Super Cup': 'Суперкубок',
  'Club World Cup': 'Клубный чемпионат мира',
  'Premiership': 'Премьершип',
  'Jupiler Pro League': 'Жюпиле Про-лига',
  'Super League': 'Суперлига',
  'Premier Liga': 'Премьер-лига',
  'J1 League': 'Джей-лига 1',
  'K League 1': 'К-лига 1',
  'A-League': 'А-лига',
};

function translateTournament(name: string): string {
  if (TOURNAMENT_NAME_RU[name]) return TOURNAMENT_NAME_RU[name];
  for (const [eng, rus] of Object.entries(TOURNAMENT_NAME_RU)) {
    if (name.includes(eng)) return name.replace(eng, rus);
  }
  return name;
}

export function parseLeagueName(fullName: string, countryCode: string): { tournament: string; country: string } {
  const countryName = getCountryName(countryCode);

  for (const prefix of COUNTRY_PREFIXES) {
    if (fullName.startsWith(prefix + ' - ')) {
      return { tournament: translateTournament(fullName.slice(prefix.length + 3)), country: prefix };
    }
    if (fullName.startsWith(prefix + ' ')) {
      return { tournament: translateTournament(fullName.slice(prefix.length + 1)), country: prefix };
    }
  }

  if (countryCode && countryCode !== '???') {
    let tournament = fullName;
    if (countryName && countryName !== countryCode.toUpperCase()) {
      tournament = tournament.replace(new RegExp('\\s*' + countryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'gi'), ' ').trim();
    }
    return { tournament: translateTournament(tournament || fullName), country: countryName };
  }

  return { tournament: translateTournament(fullName), country: '' };
}
