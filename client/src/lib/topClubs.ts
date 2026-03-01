const TOP_CLUBS: Record<string, number> = {
  'реал мадрид': 100, 'real madrid': 100,
  'барселона': 99, 'barcelona': 99, 'барса': 99,
  'манчестер юнайтед': 98, 'manchester united': 98, 'ман юнайтед': 98, 'man united': 98, 'ман утд': 98,
  'ливерпуль': 97, 'liverpool': 97,
  'бавария': 96, 'bayern': 96, 'бавария мюнхен': 96, 'bayern munich': 96, 'bayern münchen': 96,
  'манчестер сити': 95, 'manchester city': 95, 'ман сити': 95, 'man city': 95,
  'пари сен-жермен': 94, 'paris saint-germain': 94, 'псж': 94, 'psg': 94, 'paris sg': 94, 'paris saint germain': 94,
  'ювентус': 93, 'juventus': 93,
  'арсенал': 92, 'arsenal': 92,
  'челси': 91, 'chelsea': 91,
  'интер': 90, 'inter': 90, 'интер милан': 90, 'inter milan': 90, 'интернационале': 90,
  'милан': 89, 'ac milan': 89, 'ас милан': 89,
  'атлетико мадрид': 88, 'atletico madrid': 88, 'атлетико': 88, 'atlético madrid': 88, 'atlético': 88,
  'боруссия дортмунд': 87, 'borussia dortmund': 87, 'дортмунд': 87, 'bvb': 87,
  'тоттенхэм': 86, 'tottenham': 86, 'тоттенхэм хотспур': 86, 'тоттенхем': 86,
  'наполи': 85, 'napoli': 85,
  'аякс': 84, 'ajax': 84,
  'бенфика': 83, 'benfica': 83,
  'порту': 82, 'porto': 82, 'fc porto': 82,
  'рб лейпциг': 81, 'rb leipzig': 81, 'лейпциг': 81,
  'байер леверкузен': 80, 'bayer leverkusen': 80, 'леверкузен': 80,
  'зенит': 79, 'зенит санкт-петербург': 79, 'zenit': 79,
  'спартак': 78, 'спартак москва': 78, 'spartak': 78,
  'цска': 77, 'цска москва': 77, 'cska moscow': 77, 'цска м': 77,
  'динамо москва': 76, 'динамо м': 76,
  'локомотив': 75, 'локомотив москва': 75, 'локо': 75,
  'краснодар': 74, 'fk krasnodar': 74,
  'вест хэм': 73, 'west ham': 73, 'вест хэм юнайтед': 73,
  'ньюкасл': 72, 'newcastle': 72, 'ньюкасл юнайтед': 72,
  'астон вилла': 71, 'aston villa': 71,
  'марсель': 70, 'marseille': 70, 'олимпик марсель': 70,
  'лион': 69, 'lyon': 69, 'олимпик лион': 69, 'олимпик лионне': 69,
  'севилья': 68, 'sevilla': 68, 'sevilla fc': 68, 'севилья фк': 68,
  'рома': 67, 'roma': 67, 'ас рома': 67, 'as roma': 67,
  'лацио': 66, 'lazio': 66,
  'фиорентина': 65, 'fiorentina': 65,
  'вильярреал': 64, 'villarreal': 64,
  'реал сосьедад': 63, 'real sociedad': 63,
  'атлетик бильбао': 62, 'athletic bilbao': 62, 'атлетик': 62, 'athletic club': 62,
  'фенербахче': 61, 'fenerbahce': 61, 'fenerbahçe': 61,
  'галатасарай': 60, 'galatasaray': 60,
  'бешикташ': 59, 'besiktas': 59, 'beşiktaş': 59,
  'селтик': 58, 'celtic': 58,
  'рейнджерс': 57, 'rangers': 57,
  'спортинг': 56, 'sporting': 56, 'спортинг лиссабон': 56, 'спортинг лисабон': 56, 'sporting cp': 56,
  'брайтон': 55, 'brighton': 55,
  'эвертон': 54, 'everton': 54,
  'бока хуниорс': 53, 'boca juniors': 53, 'бока': 53,
  'ривер плейт': 52, 'river plate': 52,
  'фламенго': 51, 'flamengo': 51,
  'палмейрас': 50, 'palmeiras': 50,
  'коринтианс': 49, 'corinthians': 49,
  'сантос': 48, 'santos': 48,
  'сан-паулу': 47, 'sao paulo': 47, 'são paulo': 47,
  'аль-хилял': 46, 'al hilal': 46, 'аль хилаль': 46, 'al-hilal': 46,
  'аль-наср': 45, 'al nassr': 45, 'аль наср': 45, 'al-nassr': 45,
  'аль-иттихад': 44, 'al ittihad': 44, 'аль иттихад': 44, 'al-ittihad': 44,
  'аль-ахли': 43, 'al ahly': 43, 'аль ахли': 43, 'al-ahli': 43,
  'вольфсбург': 42, 'wolfsburg': 42,
  'штутгарт': 41, 'stuttgart': 41,
  'айнтрахт': 40, 'eintracht': 40, 'айнтрахт франкфурт': 40, 'eintracht frankfurt': 40,
  'монако': 39, 'monaco': 39, 'ас монако': 39,
  'лилль': 38, 'lille': 38,
  'шахтёр': 37, 'шахтер': 37, 'shakhtar': 37, 'шахтёр донецк': 37,
  'динамо киев': 36, 'dynamo kyiv': 36, 'динамо к': 36,
  'фулхэм': 35, 'fulham': 35,
  'борнмут': 34, 'bournemouth': 34,
  'кристал пэлас': 33, 'crystal palace': 33,
  'ноттингем форест': 32, 'nottingham forest': 32,
  'вулверхэмптон': 31, 'wolves': 31, 'wolverhampton': 31,
  'лестер': 30, 'leicester': 30,
};

export function getClubPopularity(teamName: string): number {
  if (!teamName) return 0;
  const normalized = teamName.toLowerCase().trim();

  if (TOP_CLUBS[normalized] !== undefined) {
    return TOP_CLUBS[normalized];
  }

  for (const [key, value] of Object.entries(TOP_CLUBS)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return value;
    }
  }

  return 0;
}

export function getMatchPopularityScore(homeName: string, awayName: string): number {
  const homeScore = getClubPopularity(homeName);
  const awayScore = getClubPopularity(awayName);
  return homeScore + awayScore;
}
