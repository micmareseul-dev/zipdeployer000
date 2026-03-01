import { useState, useMemo, useEffect, useRef } from "react";
import { ArrowLeft, Shield, Users, Calendar, Star, Shirt, Activity, Check, Loader2, Eye, MapPin, UserRound, Trophy } from "lucide-react";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { PlayoffBracket } from "@/components/PlayoffBracket";
import { useParams, Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MatchRow } from "@/components/MatchRow";
import { LeagueFlag } from "@/components/LeagueFlag";
import { parseLeagueName } from "@/lib/countryNames";
import { useFavorites } from "@/context/FavoritesContext";
import { useQuery } from "@tanstack/react-query";
import { TeamLogo } from "@/components/TeamLogo";

interface PlayerSeasonStats {
  appearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

interface SquadPlayer {
  id: string;
  name: string;
  country?: string;
  birthdate?: string;
  position?: string;
  height?: number;
  weight?: number;
  foot?: string;
  shirtNumber?: string;
  marketValue?: string;
  memberSince?: string;
  stats?: PlayerSeasonStats;
}

interface TeamMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: number;
  awayScore?: number;
  league: string;
  leagueId: string;
  status: 'live' | 'finished' | 'scheduled';
  time?: string;
  date: string;
  country?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  round?: string;
}

interface TeamVenue {
  id?: string;
  name: string;
  city?: string;
  country?: string;
  capacity?: string;
}

interface TeamManager {
  id?: string;
  name: string;
  country?: string;
}

interface TeamStandingRow {
  position: number;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  promotion?: { name: string; shortName: string };
}

interface TeamDetailsData {
  id: string;
  name: string;
  logo?: string;
  country?: string;
  leagueId?: string;
  squad?: SquadPlayer[];
  recentMatches?: TeamMatch[];
  fixturesComplete?: boolean;
  venue?: TeamVenue;
  manager?: TeamManager;
  standings?: TeamStandingRow[];
  leagueName?: string;
  form?: { id: string; date: string; homeTeam: string; awayTeam: string; homeScore: number; awayScore: number; isHome: boolean; result: 'W' | 'D' | 'L'; league?: string; sport?: string }[];
  groupStandings?: { groupName: string; rows: TeamStandingRow[] }[];
}

interface ApiResponse {
  success: boolean;
  data: TeamDetailsData;
  timestamp: string;
}

async function fetchTeamDetails(teamId: string, overrideLeagueId?: string): Promise<TeamDetailsData> {
  const params = new URLSearchParams(window.location.search);
  const country = params.get('country');
  const leagueId = overrideLeagueId || params.get('leagueId');
  const qs = new URLSearchParams();
  if (country) qs.set('country', country);
  if (leagueId) qs.set('leagueId', leagueId);
  const qsStr = qs.toString();
  const response = await fetch(`/api/teams/${teamId}${qsStr ? `?${qsStr}` : ''}`);
  if (!response.ok) {
    if (response.status === 404) throw new Error('Team not found');
    throw new Error('Failed to fetch team details');
  }
  const json: ApiResponse = await response.json();
  return json.data;
}

function calculateAge(birthdate: string): number | null {
  if (!birthdate) return null;
  const birth = new Date(birthdate);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function getPositionAbbrev(position?: string): string {
  if (!position) return '?';
  switch (position.toLowerCase()) {
    case 'goalkeeper': return 'GK';
    case 'defender': return 'DEF';
    case 'midfielder': return 'MID';
    case 'forward': return 'FWD';
    default: return position.substring(0, 3).toUpperCase();
  }
}

function getCountryFlagCode(countryCode?: string): string {
  if (!countryCode) return 'un';
  return countryCode.toLowerCase();
}

const countryNamesRu: Record<string, string> = {
  af: 'Афганистан', al: 'Албания', dz: 'Алжир', ad: 'Андорра', ao: 'Ангола',
  ag: 'Антигуа и Барбуда', ar: 'Аргентина', am: 'Армения', au: 'Австралия', at: 'Австрия',
  az: 'Азербайджан', bs: 'Багамы', bh: 'Бахрейн', bd: 'Бангладеш', bb: 'Барбадос',
  by: 'Беларусь', be: 'Бельгия', bz: 'Белиз', bj: 'Бенин', bt: 'Бутан',
  bo: 'Боливия', ba: 'Босния и Герцеговина', bw: 'Ботсвана', br: 'Бразилия', bn: 'Бруней',
  bg: 'Болгария', bf: 'Буркина-Фасо', bi: 'Бурунди', kh: 'Камбоджа', cm: 'Камерун',
  ca: 'Канада', cv: 'Кабо-Верде', cf: 'ЦАР', td: 'Чад', cl: 'Чили',
  cn: 'Китай', co: 'Колумбия', km: 'Коморы', cg: 'Конго', cd: 'ДР Конго',
  cr: 'Коста-Рика', ci: "Кот-д'Ивуар", hr: 'Хорватия', cu: 'Куба', cy: 'Кипр',
  cz: 'Чехия', dk: 'Дания', dj: 'Джибути', dm: 'Доминика', do: 'Доминикана',
  ec: 'Эквадор', eg: 'Египет', sv: 'Сальвадор', gq: 'Экваториальная Гвинея', er: 'Эритрея',
  ee: 'Эстония', sz: 'Эсватини', et: 'Эфиопия', fj: 'Фиджи', fi: 'Финляндия',
  fr: 'Франция', ga: 'Габон', gm: 'Гамбия', ge: 'Грузия', de: 'Германия',
  gh: 'Гана', gr: 'Греция', gd: 'Гренада', gt: 'Гватемала', gn: 'Гвинея',
  gw: 'Гвинея-Бисау', gy: 'Гайана', ht: 'Гаити', hn: 'Гондурас', hu: 'Венгрия',
  is: 'Исландия', in: 'Индия', id: 'Индонезия', ir: 'Иран', iq: 'Ирак',
  ie: 'Ирландия', il: 'Израиль', it: 'Италия', jm: 'Ямайка', jp: 'Япония',
  jo: 'Иордания', kz: 'Казахстан', ke: 'Кения', ki: 'Кирибати', kp: 'КНДР',
  kr: 'Южная Корея', kw: 'Кувейт', kg: 'Киргизия', la: 'Лаос', lv: 'Латвия',
  lb: 'Ливан', ls: 'Лесото', lr: 'Либерия', ly: 'Ливия', li: 'Лихтенштейн',
  lt: 'Литва', lu: 'Люксембург', mg: 'Мадагаскар', mw: 'Малави', my: 'Малайзия',
  mv: 'Мальдивы', ml: 'Мали', mt: 'Мальта', mh: 'Маршалловы Острова', mr: 'Мавритания',
  mu: 'Маврикий', mx: 'Мексика', fm: 'Микронезия', md: 'Молдова', mc: 'Монако',
  mn: 'Монголия', me: 'Черногория', ma: 'Марокко', mz: 'Мозамбик', mm: 'Мьянма',
  na: 'Намибия', nr: 'Науру', np: 'Непал', nl: 'Нидерланды', nz: 'Новая Зеландия',
  ni: 'Никарагуа', ne: 'Нигер', ng: 'Нигерия', mk: 'Северная Македония', no: 'Норвегия',
  om: 'Оман', pk: 'Пакистан', pw: 'Палау', pa: 'Панама', pg: 'Папуа-Новая Гвинея',
  py: 'Парагвай', pe: 'Перу', ph: 'Филиппины', pl: 'Польша', pt: 'Португалия',
  qa: 'Катар', ro: 'Румыния', ru: 'Россия', rw: 'Руанда', kn: 'Сент-Китс и Невис',
  lc: 'Сент-Люсия', vc: 'Сент-Винсент', ws: 'Самоа', sm: 'Сан-Марино',
  st: 'Сан-Томе и Принсипи', sa: 'Саудовская Аравия', sn: 'Сенегал', rs: 'Сербия',
  sc: 'Сейшелы', sl: 'Сьерра-Леоне', sg: 'Сингапур', sk: 'Словакия', si: 'Словения',
  sb: 'Соломоновы Острова', so: 'Сомали', za: 'ЮАР', ss: 'Южный Судан', es: 'Испания',
  lk: 'Шри-Ланка', sd: 'Судан', sr: 'Суринам', se: 'Швеция', ch: 'Швейцария',
  sy: 'Сирия', tw: 'Тайвань', tj: 'Таджикистан', tz: 'Танзания', th: 'Таиланд',
  tl: 'Восточный Тимор', tg: 'Того', to: 'Тонга', tt: 'Тринидад и Тобаго', tn: 'Тунис',
  tr: 'Турция', tm: 'Туркменистан', tv: 'Тувалу', ug: 'Уганда', ua: 'Украина',
  ae: 'ОАЭ', gb: 'Великобритания', us: 'США', uy: 'Уругвай', uz: 'Узбекистан',
  vu: 'Вануату', ve: 'Венесуэла', vn: 'Вьетнам', ye: 'Йемен', zm: 'Замбия', zw: 'Зимбабве',
  xk: 'Косово', ps: 'Палестина', hk: 'Гонконг', mo: 'Макао', pr: 'Пуэрто-Рико',
  gp: 'Гваделупа', mq: 'Мартиника', re: 'Реюньон', gf: 'Французская Гвиана',
  nc: 'Новая Каледония', pf: 'Французская Полинезия', cw: 'Кюрасао',
  en: 'Англия', sc2: 'Шотландия', wa: 'Уэльс', ni2: 'Северная Ирландия',
};

function getCountryNameRu(code?: string): string {
  if (!code) return '';
  return countryNamesRu[code.toLowerCase()] || code.toUpperCase();
}

const stadiumNamesRu: Record<string, string> = {
  'Old Trafford': 'Олд Траффорд',
  'Anfield': 'Энфилд',
  'Emirates Stadium': 'Эмирейтс',
  'Stamford Bridge': 'Стэмфорд Бридж',
  'Etihad Stadium': 'Этихад',
  'Tottenham Hotspur Stadium': 'Тоттенхэм Хотспур Стэдиум',
  'Goodison Park': 'Гудисон Парк',
  'Hill Dickinson Stadium': 'Хилл Дикинсон Стэдиум',
  'St. James\' Park': 'Сент-Джеймс Парк',
  'Molineux Stadium': 'Молиньё',
  'London Stadium': 'Лондон Стэдиум',
  'Selhurst Park': 'Селхёрст Парк',
  'Craven Cottage': 'Крейвен Коттедж',
  'King Power Stadium': 'Кинг Пауэр',
  'Elland Road': 'Элланд Роуд',
  'Vicarage Road': 'Викэридж Роуд',
  'Vitality Stadium': 'Виталити Стэдиум',
  'Carrow Road': 'Кэрроу Роуд',
  'Turf Moor': 'Тёрф Мур',
  'Villa Park': 'Вилла Парк',
  'Bramall Lane': 'Брэмолл Лейн',
  'The Hawthorns': 'Хоторнс',
  'Portman Road': 'Портман Роуд',
  'City Ground': 'Сити Граунд',
  'Gtech Community Stadium': 'Джитек Коммьюнити Стэдиум',
  'Amex Stadium': 'АМЕКС',
  'American Express Stadium': 'АМЕКС',
  'St Mary\'s Stadium': 'Сент-Мэрис',
  'Santiago Bernabéu': 'Сантьяго Бернабеу',
  'Santiago Bernabeu': 'Сантьяго Бернабеу',
  'Camp Nou': 'Камп Ноу',
  'Spotify Camp Nou': 'Камп Ноу',
  'Estadi Olímpic Lluís Companys': 'Олимпийский стадион Льюиса Компаниса',
  'Wanda Metropolitano': 'Ванда Метрополитано',
  'Cívitas Metropolitano': 'Сивитас Метрополитано',
  'Civitas Metropolitano': 'Сивитас Метрополитано',
  'San Siro': 'Сан-Сиро',
  'Stadio Giuseppe Meazza': 'Сан-Сиро',
  'Stadio Olimpico': 'Олимпийский стадион',
  'Stadio Diego Armando Maradona': 'Стадион Диего Армандо Марадоны',
  'Allianz Stadium': 'Альянц',
  'Allianz Arena': 'Альянц Арена',
  'Signal Iduna Park': 'Сигнал Идуна Парк',
  'Westfalenstadion': 'Вестфаленштадион',
  'Olympiastadion': 'Олимпийский стадион',
  'Volksparkstadion': 'Фолькспаркштадион',
  'Red Bull Arena': 'Ред Булл Арена',
  'Mercedes-Benz Arena': 'Мерседес-Бенц Арена',
  'Parc des Princes': 'Парк де Пренс',
  'Stade de France': 'Стад де Франс',
  'Stade Vélodrome': 'Велодром',
  'Groupama Stadium': 'Группама',
  'Stade Pierre-Mauroy': 'Стад Пьер-Моруа',
  'Maracanã': 'Маракана',
  'Maracana': 'Маракана',
  'Arena Corinthians': 'Арена Коринтианс',
  'Neo Química Arena': 'Нео Кимика Арена',
  'Luzhniki Stadium': 'Лужники',
  'Luzhniki': 'Лужники',
  'Otkritie Arena': 'Открытие Арена',
  'Gazprom Arena': 'Газпром Арена',
  'Johan Cruyff Arena': 'Йохан Кройфф Арена',
  'De Kuip': 'Де Кёйп',
  'Estádio da Luz': 'Эштадиу да Луш',
  'Estádio do Dragão': 'Эштадиу ду Драган',
  'Wembley Stadium': 'Уэмбли',
  'Celtic Park': 'Селтик Парк',
  'Ibrox Stadium': 'Айброкс',
};

const cityNamesRu: Record<string, string> = {
  'London': 'Лондон', 'Manchester': 'Манчестер', 'Liverpool': 'Ливерпуль',
  'Birmingham': 'Бирмингем', 'Leeds': 'Лидс', 'Sheffield': 'Шеффилд',
  'Newcastle upon Tyne': 'Ньюкасл', 'Newcastle': 'Ньюкасл',
  'Wolverhampton': 'Вулверхэмптон', 'Leicester': 'Лестер',
  'Nottingham': 'Ноттингем', 'Southampton': 'Саутгемптон',
  'Brighton': 'Брайтон', 'Bournemouth': 'Борнмут', 'Burnley': 'Бёрнли',
  'Norwich': 'Норвич', 'Watford': 'Уотфорд', 'Ipswich': 'Ипсвич',
  'Brentford': 'Брентфорд', 'West Bromwich': 'Уэст Бромвич',
  'Madrid': 'Мадрид', 'Barcelona': 'Барселона', 'Sevilla': 'Севилья',
  'Seville': 'Севилья', 'Valencia': 'Валенсия', 'Bilbao': 'Бильбао',
  'Milan': 'Милан', 'Milano': 'Милан', 'Rome': 'Рим', 'Roma': 'Рим',
  'Turin': 'Турин', 'Torino': 'Турин', 'Naples': 'Неаполь', 'Napoli': 'Неаполь',
  'Florence': 'Флоренция', 'Firenze': 'Флоренция', 'Genoa': 'Генуя', 'Genova': 'Генуя',
  'Bologna': 'Болонья', 'Bergamo': 'Бергамо', 'Verona': 'Верона',
  'Munich': 'Мюнхен', 'München': 'Мюнхен', 'Berlin': 'Берлин',
  'Dortmund': 'Дортмунд', 'Hamburg': 'Гамбург', 'Frankfurt': 'Франкфурт',
  'Stuttgart': 'Штутгарт', 'Cologne': 'Кёльн', 'Köln': 'Кёльн',
  'Gelsenkirchen': 'Гельзенкирхен', 'Leipzig': 'Лейпциг',
  'Leverkusen': 'Леверкузен', 'Bremen': 'Бремен', 'Wolfsburg': 'Вольфсбург',
  'Mönchengladbach': 'Мёнхенгладбах', 'Freiburg': 'Фрайбург',
  'Paris': 'Париж', 'Marseille': 'Марсель', 'Lyon': 'Лион',
  'Lille': 'Лилль', 'Nice': 'Ницца', 'Monaco': 'Монако',
  'Bordeaux': 'Бордо', 'Toulouse': 'Тулуза', 'Nantes': 'Нант',
  'Strasbourg': 'Страсбург', 'Montpellier': 'Монпелье', 'Rennes': 'Ренн',
  'Lens': 'Ланс', 'Reims': 'Реймс', 'Brest': 'Брест',
  'Lisbon': 'Лиссабон', 'Lisboa': 'Лиссабон', 'Porto': 'Порту',
  'Amsterdam': 'Амстердам', 'Rotterdam': 'Роттердам', 'Eindhoven': 'Эйндховен',
  'Moscow': 'Москва', 'Moskva': 'Москва', 'Saint Petersburg': 'Санкт-Петербург',
  'St. Petersburg': 'Санкт-Петербург',
  'Rio de Janeiro': 'Рио-де-Жанейро', 'São Paulo': 'Сан-Паулу',
  'Sao Paulo': 'Сан-Паулу', 'Buenos Aires': 'Буэнос-Айрес',
  'Bogota': 'Богота', 'Bogotá': 'Богота', 'Lima': 'Лима',
  'Istanbul': 'Стамбул', 'Ankara': 'Анкара',
  'Athens': 'Афины', 'Athina': 'Афины',
  'Belgrade': 'Белград', 'Beograd': 'Белград',
  'Zagreb': 'Загреб', 'Prague': 'Прага', 'Praha': 'Прага',
  'Warsaw': 'Варшава', 'Warszawa': 'Варшава',
  'Vienna': 'Вена', 'Wien': 'Вена',
  'Bucharest': 'Бухарест', 'București': 'Бухарест',
  'Budapest': 'Будапешт', 'Kyiv': 'Киев', 'Kiev': 'Киев',
  'Copenhagen': 'Копенгаген', 'København': 'Копенгаген',
  'Stockholm': 'Стокгольм', 'Oslo': 'Осло', 'Helsinki': 'Хельсинки',
  'Glasgow': 'Глазго', 'Edinburgh': 'Эдинбург', 'Dublin': 'Дублин',
  'Brussels': 'Брюссель', 'Bruxelles': 'Брюссель',
  'Bruges': 'Брюгге', 'Brugge': 'Брюгге',
  'Zurich': 'Цюрих', 'Zürich': 'Цюрих', 'Basel': 'Базель',
  'Bern': 'Берн', 'Geneva': 'Женева', 'Genève': 'Женева',
};

function translateStadium(name?: string): string {
  if (!name) return '';
  return stadiumNamesRu[name] || name;
}

function translateCity(name?: string): string {
  if (!name) return '';
  return cityNamesRu[name] || name;
}

type TabType = 'overview' | 'calendar' | 'squad' | 'table';
type StandingsSubTab = 'league_phase' | 'playoff';

const TOURNAMENT_LEAGUE_IDS = new Set([
  '1040', '1067', '34541',
  '309', '32482',
  '36174', '1268',
  '38252', '38266',
  '251', '308',
  '438', '451',
]);

const EUROPEAN_CUP_IDS = new Set(['1040', '1067', '34541']);

export default function TeamDetailsPage() {
  const { id } = useParams();
  const [location] = useLocation();
  const { isFavoriteTeam, toggleFavoriteTeam } = useFavorites();
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const urlLeagueId = useMemo(() => new URLSearchParams(window.location.search).get('leagueId') || '', [id, location]);
  const [calendarLeagueFilter, setCalendarLeagueFilter] = useState<string>(urlLeagueId || 'all');
  const [calendarMatchFilter, setCalendarMatchFilter] = useState<'scheduled' | 'finished' | 'all'>('scheduled');
  const [standingsSubTab, setStandingsSubTab] = useState<StandingsSubTab>('league_phase');
  const [cupPath, setCupPath] = useState<'rpl' | 'regional' | 'playoff'>('rpl');
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);

  useEffect(() => {
    setCalendarLeagueFilter(urlLeagueId || 'all');
    setActiveTab('overview');
  }, [id, urlLeagueId]);

  const teamId = id ? decodeURIComponent(id) : '';

  const { data: team, isLoading, error } = useQuery({
    queryKey: ['team', teamId],
    queryFn: () => fetchTeamDetails(teamId),
    enabled: !!teamId,
    staleTime: 1000 * 60 * 2,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data && data.fixturesComplete === false) return 3000;
      return false;
    },
  });

  const priorityLeagueId = useMemo(() => {
    if (!team?.recentMatches) return undefined;
    const seen = new Set<string>();
    const leagues: { leagueId: string }[] = [];
    team.recentMatches.forEach((m: any) => {
      if (!seen.has(m.leagueId)) {
        seen.add(m.leagueId);
        leagues.push({ leagueId: m.leagueId });
      }
    });
    const cup = leagues.find(l => EUROPEAN_CUP_IDS.has(l.leagueId));
    return cup?.leagueId || leagues[0]?.leagueId;
  }, [team?.recentMatches]);

  const firstDomesticLeagueId = useMemo(() => {
    if (!team?.recentMatches) return undefined;
    const intl = ['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania'];
    const m0 = team.recentMatches.find((m: any) => !intl.includes((m.country || '').toLowerCase()) && !EUROPEAN_CUP_IDS.has(m.leagueId));
    return m0?.leagueId;
  }, [team?.recentMatches]);

  const effectiveLeagueId = calendarLeagueFilter === 'all' ? (urlLeagueId || priorityLeagueId) : calendarLeagueFilter;
  const standingsLeagueToFetch = effectiveLeagueId && team?.leagueId && String(effectiveLeagueId) !== String(team.leagueId)
    ? effectiveLeagueId : undefined;
  const { data: standingsOverride } = useQuery({
    queryKey: ['team', teamId, 'standings', standingsLeagueToFetch],
    queryFn: async () => {
      const res = await fetch(`/api/teams/${teamId}?leagueId=${standingsLeagueToFetch}`);
      if (!res.ok) return null;
      const json = await res.json();
      return { standings: json.data?.standings, leagueName: json.data?.leagueName, leagueId: standingsLeagueToFetch, groupStandings: json.data?.groupStandings };
    },
    enabled: !!standingsLeagueToFetch,
    staleTime: 1000 * 60 * 5,
  });

  const tournamentLeagueId = TOURNAMENT_LEAGUE_IDS.has(effectiveLeagueId || '') ? effectiveLeagueId : undefined;
  const tournamentFixturesRetryRef = useRef(0);
  const { data: tournamentFixturesData } = useQuery({
    queryKey: ['league-fixtures', tournamentLeagueId],
    queryFn: async () => {
      const [leagueRes, fixturesRes] = await Promise.all([
        fetch(`/api/leagues/${tournamentLeagueId}`).catch(() => null),
        fetch(`/api/leagues/${tournamentLeagueId}/fixtures`).catch(() => null),
      ]);
      const result: any[] = [];
      let isComplete = true;
      const normalize = (m: any) => ({
        id: m.id,
        homeTeam: typeof m.homeTeam === 'object' && m.homeTeam ? m.homeTeam : { id: m.homeTeamId || '', name: typeof m.homeTeam === 'string' ? m.homeTeam : '', score: m.homeScore, logo: m.homeTeamLogo },
        awayTeam: typeof m.awayTeam === 'object' && m.awayTeam ? m.awayTeam : { id: m.awayTeamId || '', name: typeof m.awayTeam === 'string' ? m.awayTeam : '', score: m.awayScore, logo: m.awayTeamLogo },
        homeTeamId: m.homeTeamId || (typeof m.homeTeam === 'object' ? m.homeTeam?.id : '') || '',
        awayTeamId: m.awayTeamId || (typeof m.awayTeam === 'object' ? m.awayTeam?.id : '') || '',
        homeScore: m.homeScore ?? (typeof m.homeTeam === 'object' ? m.homeTeam?.score : undefined),
        awayScore: m.awayScore ?? (typeof m.awayTeam === 'object' ? m.awayTeam?.score : undefined),
        homeTeamLogo: m.homeTeamLogo || (typeof m.homeTeam === 'object' ? m.homeTeam?.logo : undefined),
        awayTeamLogo: m.awayTeamLogo || (typeof m.awayTeam === 'object' ? m.awayTeam?.logo : undefined),
        status: m.status,
        date: m.date,
        time: m.time,
        round: m.round || m.extra?.round || 0,
        sport: m.sport || 'soccer',
        league: m.league || '',
        leagueId: m.leagueId || tournamentLeagueId,
        penaltyScore: m.penaltyScore,
        country: m.country,
      });
      if (leagueRes?.ok) {
        const json = await leagueRes.json();
        ((json.data || json).matches || []).forEach((m: any) => result.push(normalize(m)));
      }
      if (fixturesRes?.ok) {
        const json = await fixturesRes.json();
        if (!json.complete) isComplete = false;
        const fData = json.data || json;
        [...(fData.finished || []), ...(fData.scheduled || [])].forEach((m: any) => result.push(normalize(m)));
      }
      const deduped = new Map<string, any>();
      for (const m of result) { if (m.id && !deduped.has(m.id)) deduped.set(m.id, m); }
      return { matches: Array.from(deduped.values()), complete: isComplete };
    },
    enabled: !!tournamentLeagueId,
    staleTime: 1000 * 60 * 5,
    refetchInterval: (query) => {
      const data = query.state.data as { complete: boolean } | undefined;
      if (data && !data.complete && tournamentFixturesRetryRef.current < 20) {
        tournamentFixturesRetryRef.current++;
        return tournamentFixturesRetryRef.current <= 3 ? 3000 : 8000;
      }
      return false;
    },
  });
  const tournamentFixtures = tournamentFixturesData?.matches;

  const formLeagueId = standingsLeagueToFetch || team?.leagueId || '';
  const formRetryCountRef = useRef(0);
  const { data: standingsFormResult } = useQuery<{ teamForm: Record<string, ('W' | 'D' | 'L')[]>; complete: boolean }>({
    queryKey: ['league-team-form', formLeagueId],
    queryFn: async () => {
      const res = await fetch(`/api/leagues/${formLeagueId}/fixtures`);
      if (!res.ok) return { teamForm: {}, complete: true };
      const json = await res.json();
      const fData = json.data || json;
      const complete = json.complete !== false;
      if (complete) formRetryCountRef.current = 0;
      else formRetryCountRef.current++;
      return { teamForm: fData.teamForm || {}, complete };
    },
    enabled: !!formLeagueId,
    staleTime: 1000 * 30,
    refetchInterval: (query) => {
      const d = query.state.data;
      if (d && !d.complete && formRetryCountRef.current < 15) return 3000;
      return false;
    },
  });
  const standingsTeamForm = useMemo(() => {
    const base = { ...(standingsFormResult?.teamForm || {}) };
    if (team?.id && team?.form?.length) {
      base[String(team.id)] = team.form.slice(0, 5).map(f => f.result);
    }
    return base;
  }, [standingsFormResult?.teamForm, team?.id, team?.form]);

  const isFavorite = team ? isFavoriteTeam(team.id) : false;

  const normalizePosition = (pos?: string): string => {
    if (!pos) return 'Unknown';
    const lower = pos.toLowerCase();
    if (lower === 'guard' || lower === 'goalkeeper') return 'Goalkeeper';
    if (lower === 'defender') return 'Defender';
    if (lower === 'midfielder') return 'Midfielder';
    if (lower === 'forward' || lower === 'attacker') return 'Forward';
    return 'Unknown';
  };

  const groupPlayersByPosition = (players: SquadPlayer[] = []) => {
    const groups: Record<string, SquadPlayer[]> = {
      'Goalkeeper': [],
      'Defender': [],
      'Midfielder': [],
      'Forward': [],
      'Unknown': [],
    };
    players.forEach(p => {
      const pos = normalizePosition(p.position);
      groups[pos].push(p);
    });
    return groups;
  };

  const transformMatch = (match: TeamMatch) => ({
    ...match,
    homeTeam: { name: match.homeTeam, logo: match.homeTeamLogo, score: match.homeScore },
    awayTeam: { name: match.awayTeam, logo: match.awayTeamLogo, score: match.awayScore },
  });

  const getDateKey = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  };

  const formatDateHeader = (dateKey: string) => {
    const d = new Date(dateKey + 'T12:00:00');
    const today = new Date();
    const todayKey = today.toISOString().split('T')[0];
    const tomorrowKey = new Date(today.getTime() + 86400000).toISOString().split('T')[0];
    const yesterdayKey = new Date(today.getTime() - 86400000).toISOString().split('T')[0];
    const dayName = d.toLocaleDateString('ru-RU', { weekday: 'short' });
    const dateStr = d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
    if (dateKey === todayKey) return `Сегодня, ${dateStr}`;
    if (dateKey === tomorrowKey) return `Завтра, ${dateStr}`;
    if (dateKey === yesterdayKey) return `Вчера, ${dateStr}`;
    return `${dayName.charAt(0).toUpperCase() + dayName.slice(1)}, ${dateStr}`;
  };

  const groupByDate = (matches: TeamMatch[]) => {
    const dateMap: Record<string, TeamMatch[]> = {};
    matches.forEach(m => {
      const key = getDateKey(m.date);
      if (!key) return;
      if (!dateMap[key]) dateMap[key] = [];
      dateMap[key].push(m);
    });
    return Object.entries(dateMap)
      .map(([dateKey, ms]) => ({
        dateKey,
        matches: ms.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
      }));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans flex flex-col">
        <Header />
        <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
          <Sidebar />
          <main className="flex-1 min-w-0 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="w-8 h-8 text-gray-500 animate-spin mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">Загрузка данных команды...</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="min-h-screen bg-background font-sans flex flex-col">
        <Header />
        <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
          <Sidebar />
          <main className="flex-1 min-w-0">
            <div className="bg-secondary/50 rounded-xl overflow-hidden border border-white/5 p-8 text-center">
              <Shield className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-white mb-2">Команда не найдена</h3>
              <p className="text-muted-foreground text-sm mb-4">К сожалению, мы не смогли найти информацию об этой команде.</p>
              <Link href="/">
                <Button variant="default" data-testid="button-back-home">Вернуться на главную</Button>
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  const allMatches = team.recentMatches || [];
  const liveMatches = allMatches.filter(m => m.status === 'live');
  const scheduledMatches = allMatches.filter(m => m.status === 'scheduled').sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const finishedMatches = allMatches.filter(m => m.status === 'finished').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const groupedPlayers = groupPlayersByPosition(team.squad);

  const intlCountriesList = ['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania'];
  const teamLeagues = (() => {
    const seen = new Set<string>();
    const leagues: { leagueId: string; league: string; country?: string }[] = [];
    allMatches.forEach(m => {
      if (!seen.has(m.leagueId)) {
        seen.add(m.leagueId);
        leagues.push({ leagueId: m.leagueId, league: m.league, country: m.country });
      }
    });
    leagues.sort((a, b) => {
      const aIsCup = EUROPEAN_CUP_IDS.has(a.leagueId);
      const bIsCup = EUROPEAN_CUP_IDS.has(b.leagueId);
      if (aIsCup && !bIsCup) return -1;
      if (!aIsCup && bIsCup) return 1;
      return 0;
    });
    return leagues;
  })();

  const selectedLeagueId = calendarLeagueFilter === 'all'
    ? (urlLeagueId && teamLeagues.some(l => l.leagueId === urlLeagueId) ? urlLeagueId : 'all')
    : calendarLeagueFilter;

  const hasOverride = !!standingsLeagueToFetch && standingsOverride !== undefined && standingsOverride !== null;
  const displayStandings = hasOverride ? (standingsOverride.standings || []) : (team?.standings || []);
  const displayLeagueName = hasOverride ? (standingsOverride.leagueName || '') : (team?.leagueName || '');
  const displayLeagueId = String(hasOverride ? (standingsOverride.leagueId || selectedLeagueId) : (team?.leagueId || ''));
  const displayGroupStandings = hasOverride ? (standingsOverride.groupStandings || []) : (team?.groupStandings || []);

  const tabs = [
    { id: 'overview' as const, label: 'Сводка', icon: Eye },
    { id: 'calendar' as const, label: 'Календарь', icon: Calendar },
    { id: 'squad' as const, label: 'Состав', icon: Shirt },
    ...(displayStandings?.length || team?.standings?.length || teamLeagues.length > 0 ? [{ id: 'table' as const, label: 'Таблица', icon: Activity }] : []),
  ];

  const filteredLiveMatches = selectedLeagueId === 'all' ? liveMatches : liveMatches.filter(m => m.leagueId === selectedLeagueId);
  const filteredScheduledMatches = selectedLeagueId === 'all' ? scheduledMatches : scheduledMatches.filter(m => m.leagueId === selectedLeagueId);
  const filteredFinishedMatches = selectedLeagueId === 'all' ? finishedMatches : finishedMatches.filter(m => m.leagueId === selectedLeagueId);

  const scheduledByDate = groupByDate(filteredScheduledMatches).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const finishedByDate = groupByDate(filteredFinishedMatches).sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const twoWeeksMs = 14 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const overviewScheduled = filteredScheduledMatches.filter(m => new Date(m.date).getTime() - now <= twoWeeksMs);
  const overviewFinished = filteredFinishedMatches.filter(m => now - new Date(m.date).getTime() <= twoWeeksMs);
  const overviewScheduledByDate = groupByDate(overviewScheduled).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const overviewFinishedByDate = groupByDate(overviewFinished).sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  type LeagueGroup = { key: string; league: string; leagueId: string; country?: string; matches: TeamMatch[] };

  const groupByConsecutiveLeague = (matches: TeamMatch[]): LeagueGroup[] => {
    const groups: LeagueGroup[] = [];
    matches.forEach(m => {
      const last = groups[groups.length - 1];
      if (last && last.leagueId === m.leagueId) {
        last.matches.push(m);
      } else {
        groups.push({
          key: `${m.leagueId}:${groups.length}`,
          league: m.league,
          leagueId: m.leagueId,
          country: m.country,
          matches: [m],
        });
      }
    });
    return groups;
  };

  const groupByRoundInLeague = (matches: TeamMatch[]) => {
    const rounds: { round: string; matches: TeamMatch[] }[] = [];
    matches.forEach(m => {
      const r = m.round || '0';
      const last = rounds[rounds.length - 1];
      if (last && last.round === r) {
        last.matches.push(m);
      } else {
        rounds.push({ round: r, matches: [m] });
      }
    });
    return rounds;
  };

  const groupByDateInBlock = (matches: TeamMatch[]) => {
    const dateMap: Record<string, { ts: number; matches: TeamMatch[] }> = {};
    matches.forEach(m => {
      const dateObj = m.date ? new Date(m.date) : null;
      const d = dateObj && !isNaN(dateObj.getTime())
        ? dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
        : 'Дата не указана';
      if (!dateMap[d]) dateMap[d] = { ts: dateObj?.getTime() || 0, matches: [] };
      dateMap[d].matches.push(m);
    });
    return Object.entries(dateMap).sort((a, b) => a[1].ts - b[1].ts);
  };

  const renderLeagueBlock = (group: LeagueGroup) => {
    const roundGroups = groupByRoundInLeague(group.matches);
    return (
      <div key={group.key} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
        <div className="bg-black/90 px-4 py-[7px] flex items-center gap-2.5 border-b border-white/5">
          <LeagueFlag leagueName={group.league || ''} countryCode={(group.country || 'eu').toLowerCase()} size="md" className="flex-shrink-0" />
          <Link href={`/league/${group.leagueId}`}>
            <span className="text-xs font-semibold text-white hover:opacity-80 transition-opacity cursor-pointer">
              {parseLeagueName(group.league || '', group.country || '').tournament}
            </span>
          </Link>
          {parseLeagueName(group.league || '', group.country || '').country && (
            <span className="text-[10px] text-white/40">{parseLeagueName(group.league || '', group.country || '').country}</span>
          )}
        </div>
        {roundGroups.map(rg => {
          const roundNum = parseInt(rg.round);
          const intlCountries = ['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania'];
          const isInternational = intlCountries.includes((group.country || '').toLowerCase());
          const showRound = rg.round !== '0' && !isNaN(roundNum) && roundNum <= 50 && !isInternational;
          const dateGroups = groupByDateInBlock(rg.matches);
          return (
            <div key={rg.round}>
              {showRound && (
                <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                  <span className="text-sm font-semibold text-gray-300">{rg.round}-й тур</span>
                </div>
              )}
              {dateGroups.map(([date, { matches: dateMatches }]) => (
                <div key={date}>
                  <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                    <span className="text-[11px] text-gray-500">{date}</span>
                  </div>
                  <div className="divide-y divide-white/5">
                    {dateMatches.map((match, idx) => (
                      <MatchRow
                        key={match.id}
                        match={transformMatch(match)}
                        isLast={idx === dateMatches.length - 1}
                        hideOdds={true}
                        hideDate={true}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );
  };

  const renderMatchWithLeague = (match: TeamMatch, index: number, isLast: boolean) => (
    <div key={match.id}>
      <div className="bg-black/90 px-4 py-[7px] flex items-center gap-2.5">
        <LeagueFlag leagueName={match.league || ''} countryCode={(match.country || 'eu').toLowerCase()} size="md" className="flex-shrink-0" />
        <Link href={`/league/${match.leagueId}`}>
          <span className="text-xs font-semibold text-white hover:opacity-80 transition-opacity cursor-pointer">
            {parseLeagueName(match.league || '', match.country || '').tournament}
          </span>
        </Link>
        {parseLeagueName(match.league || '', match.country || '').country && (
          <span className="text-[10px] text-white/40">{parseLeagueName(match.league || '', match.country || '').country}</span>
        )}
        {match.round && parseInt(match.round) <= 50 && !['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania'].includes((match.country || '').toLowerCase()) && (
          <>
            <span className="text-white/10">•</span>
            <span className="text-[10px] text-white/40">{match.round}-й тур</span>
          </>
        )}
      </div>
      <MatchRow
        match={transformMatch(match)}
        isLast={isLast}
        hideOdds={true}
      />
    </div>
  );

  const renderDateBlock = (group: { dateKey: string; matches: TeamMatch[] }, showLeague = false) => (
    <div key={group.dateKey} className="space-y-0">
      <div className="px-3 py-2 bg-white/[0.04] rounded-t-lg border border-white/5 border-b-0 flex items-center gap-2">
        <Calendar className="w-3.5 h-3.5 text-gray-500" />
        <span className="text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
          {formatDateHeader(group.dateKey)}
        </span>
      </div>
      <div className="rounded-b-lg border border-white/5 bg-black/20 overflow-hidden divide-y divide-white/5">
        {showLeague ? group.matches.map((match, index) =>
          renderMatchWithLeague(match, index, index === group.matches.length - 1)
        ) : group.matches.map((match, index) => (
          <MatchRow
            key={match.id}
            match={transformMatch(match)}
            isLast={index === group.matches.length - 1}
            hideOdds={true}
          />
        ))}
      </div>
    </div>
  );

  const positionNameRu = (pos: string) => {
    switch (pos) {
      case 'Goalkeeper': return 'Вратари';
      case 'Defender': return 'Защитники';
      case 'Midfielder': return 'Полузащитники';
      case 'Forward': return 'Нападающие';
      default: return 'Без позиции';
    }
  };

  const positionSingularRu = (pos?: string) => {
    switch (pos) {
      case 'Goalkeeper': return 'Вратарь';
      case 'Defender': return 'Защитник';
      case 'Midfielder': return 'Полузащитник';
      case 'Forward': return 'Нападающий';
      default: return '';
    }
  };

  const footRu = (foot?: string) => {
    if (!foot) return '';
    switch (foot.toLowerCase()) {
      case 'right': return 'Правая';
      case 'left': return 'Левая';
      case 'both': return 'Обе';
      default: return foot;
    }
  };

  const formatMarketValue = (val?: string) => {
    if (!val) return '';
    const num = parseInt(val.replace(/[^\d]/g, ''), 10);
    if (isNaN(num) || num === 0) return val;
    if (num >= 1_000_000_000) return `€${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} млрд`;
    if (num >= 1_000_000) return `€${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} млн`;
    if (num >= 1_000) return `€${(num / 1_000).toFixed(0)} тыс`;
    return `€${num}`;
  };

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col">
      <Header />

      <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
        <Sidebar />

        <main className="flex-1 min-w-0">
          <div className="flex gap-4">
            <div className="flex-1 min-w-0">
              <div className="bg-secondary/50 rounded-xl overflow-hidden border border-white/5">
                <div className="bg-black/90 px-4 py-2.5 flex items-center gap-3 border-b border-white/5">
                  <button onClick={() => window.history.back()} className="flex items-center text-white/60 hover:text-white transition-colors" data-testid="button-back">
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  {team.country && (
                    <img
                      src={`https://flagcdn.com/24x18/${getCountryFlagCode(team.country)}.png`}
                      alt=""
                      className="w-5 h-3.5 rounded-[2px] object-cover opacity-80"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                  )}
                  <span className="text-xs font-medium text-white/80 truncate">
                    {team.country ? getCountryNameRu(team.country) : ''}
                  </span>
                </div>

                <div className="p-4 border-b border-white/5">
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {team.logo ? (
                        <img src={team.logo} alt={team.name} className="w-12 h-12 object-contain" />
                      ) : (
                        <Shield className="w-6 h-6 text-gray-400" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h1 className="text-lg font-bold text-white leading-tight" data-testid="text-team-name">
                        {team.name}
                      </h1>
                      {teamLeagues.length > 0 ? (
                        <div className="flex items-center gap-3 mt-1">
                          {teamLeagues.map(lg => (
                            <button
                              key={lg.leagueId}
                              onClick={() => {
                                setCalendarLeagueFilter(lg.leagueId);
                                setStandingsSubTab('league_phase');
                              }}
                              className={cn(
                                "text-[12px] transition-colors",
                                selectedLeagueId === lg.leagueId
                                  ? "text-gray-200 font-medium"
                                  : "text-gray-500 hover:text-gray-300"
                              )}
                              data-testid={`header-league-${lg.leagueId}`}
                            >
                              {parseLeagueName(lg.league || '', lg.country || '').tournament}
                            </button>
                          ))}
                        </div>
                      ) : team.leagueName ? (
                        <div className="text-xs text-muted-foreground mt-0.5">{team.leagueName}</div>
                      ) : null}
                      {(() => {
                        const last5 = team.form
                          ? team.form.slice(0, 5).map(f => f.result)
                          : finishedMatches.slice(0, 5).map(m => {
                              const isHome = m.homeTeamId === team.id;
                              const teamScore = isHome ? (m.homeScore ?? 0) : (m.awayScore ?? 0);
                              const oppScore = isHome ? (m.awayScore ?? 0) : (m.homeScore ?? 0);
                              if (teamScore > oppScore) return 'W';
                              if (teamScore < oppScore) return 'L';
                              return 'D';
                            });
                        if (last5.length === 0) return null;
                        return (
                          <div className="flex items-center gap-1 mt-1.5" data-testid="team-form">
                            {last5.map((r, i) => (
                              <div
                                key={i}
                                className={cn(
                                  "w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold",
                                  r === 'W' && "bg-green-500/20 text-green-400",
                                  r === 'D' && "bg-yellow-500/20 text-yellow-400",
                                  r === 'L' && "bg-red-500/20 text-red-400",
                                )}
                                data-testid={`form-result-${i}`}
                              >
                                {r === 'W' ? <Check className="w-3 h-3" /> : r === 'D' ? '—' : '✕'}
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    {team.country && (
                      <img
                        src={`https://flagcdn.com/40x30/${getCountryFlagCode(team.country)}.png`}
                        alt=""
                        className="w-8 h-6 rounded-[2px] object-cover opacity-80 flex-shrink-0 mt-1"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                      />
                    )}
                    <button
                      onClick={() => toggleFavoriteTeam({ id: team.id, name: team.name, logo: team.logo, country: team.country })}
                      className="flex-shrink-0 mt-1"
                      data-testid="button-favorite-team"
                    >
                      <Star
                        className={cn(
                          "w-5 h-5 transition-colors",
                          isFavorite ? "fill-yellow-400 text-yellow-400" : "text-gray-500 hover:text-gray-300"
                        )}
                      />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap mt-3">
                    {team.venue?.city && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] text-[11px] text-gray-400" data-testid="text-team-city">
                        <MapPin className="w-3 h-3" />
                        {translateCity(team.venue.city)}
                      </span>
                    )}
                    {team.venue && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] text-[11px] text-gray-400" data-testid="text-team-venue">
                        Стадион: {translateStadium(team.venue.name)}
                        {team.venue.capacity && ` (${parseInt(team.venue.capacity).toLocaleString('ru-RU')})`}
                      </span>
                    )}
                    {team.squad && team.squad.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] text-[11px] text-gray-400">
                        <Users className="w-3 h-3" />
                        {team.squad.length} игроков
                      </span>
                    )}
                    {team.manager && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08] text-[11px] text-gray-400" data-testid="info-manager">
                        Тренер: {team.manager.name}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 px-3 py-1.5 border-b border-white/5 overflow-x-auto no-scrollbar bg-black/10">
                  {tabs.map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap rounded",
                        activeTab === tab.id
                          ? "text-white bg-white/10"
                          : "text-muted-foreground hover:text-white hover:bg-white/5"
                      )}
                      data-testid={`tab-${tab.id}`}
                    >
                      <tab.icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="p-4">
                  {activeTab === 'overview' && (
                    <div className="space-y-4">
                      {(() => {
                        const allUpcoming = [...filteredLiveMatches, ...filteredScheduledMatches].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                        const allFinished = [...filteredFinishedMatches].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

                        if (allUpcoming.length === 0 && allFinished.length === 0) {
                          return (
                            <div className="py-8 text-center text-gray-500 text-xs">
                              <Calendar className="w-8 h-8 mx-auto mb-3 opacity-50" />
                              Матчей не найдено
                            </div>
                          );
                        }

                        const groupByLeague = (matches: TeamMatch[]) => {
                          const leagueMap = new Map<string, LeagueGroup>();
                          const order: string[] = [];
                          matches.forEach(m => {
                            if (!leagueMap.has(m.leagueId)) {
                              leagueMap.set(m.leagueId, {
                                key: m.leagueId,
                                league: m.league,
                                leagueId: m.leagueId,
                                country: m.country,
                                matches: [],
                              });
                              order.push(m.leagueId);
                            }
                            leagueMap.get(m.leagueId)!.matches.push(m);
                          });
                          return order.map(id => leagueMap.get(id)!);
                        };

                        const scheduledByLeague = groupByLeague(allUpcoming).map(g => ({
                          ...g,
                          key: `sched-${g.key}`,
                          matches: g.matches.slice(0, 4),
                        }));
                        const finishedByLeague = groupByLeague(allFinished).map(g => ({
                          ...g,
                          key: `fin-${g.key}`,
                          matches: g.matches.slice(0, 2),
                        }));

                        return (
                          <>
                            {scheduledByLeague.length > 0 && (
                              <>
                                <div className="px-1">
                                  <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Предстоящие матчи</span>
                                </div>
                                {scheduledByLeague.map(g => renderLeagueBlock(g))}
                              </>
                            )}
                            {finishedByLeague.length > 0 && (
                              <>
                                <div className="px-1 mt-2">
                                  <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Завершенные</span>
                                </div>
                                {finishedByLeague.map(g => renderLeagueBlock(g))}
                              </>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}

                  {activeTab === 'calendar' && (
                    <div className="space-y-4">
                      {allMatches.length > 0 ? (
                        <>
                          {(() => {
                            const calScheduledGroups = groupByConsecutiveLeague(
                              [...filteredLiveMatches, ...filteredScheduledMatches].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                            );
                            const calFinishedGroups = groupByConsecutiveLeague(
                              [...filteredFinishedMatches].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                            );
                            return (
                              <>
                                <div className="flex items-center gap-3 overflow-x-auto no-scrollbar border-b border-white/5 mb-5 pb-1">
                                  {([
                                    { key: 'scheduled' as const, label: 'Предстоящие' },
                                    { key: 'finished' as const, label: 'Завершённые' },
                                    { key: 'all' as const, label: 'Все туры' },
                                  ]).map(tab => (
                                    <button
                                      key={tab.key}
                                      onClick={() => setCalendarMatchFilter(tab.key)}
                                      className={cn(
                                        "px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap rounded-md",
                                        calendarMatchFilter === tab.key
                                          ? "bg-white/10 text-white"
                                          : "text-gray-400 hover:text-gray-300"
                                      )}
                                      data-testid={`filter-match-${tab.key}`}
                                    >
                                      {tab.label}
                                    </button>
                                  ))}
                                </div>
                                {(calendarMatchFilter === 'scheduled' || calendarMatchFilter === 'all') && calScheduledGroups.length > 0 && (
                                  <>
                                    {calendarMatchFilter === 'all' && (
                                      <div className="px-1">
                                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Предстоящие матчи</span>
                                      </div>
                                    )}
                                    {calScheduledGroups.map(g => renderLeagueBlock(g))}
                                  </>
                                )}
                                {(calendarMatchFilter === 'finished' || calendarMatchFilter === 'all') && calFinishedGroups.length > 0 && (
                                  <>
                                    {calendarMatchFilter === 'all' && (
                                      <div className="px-1 mt-2">
                                        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Сыгранные матчи</span>
                                      </div>
                                    )}
                                    {calFinishedGroups.map(g => renderLeagueBlock(g))}
                                  </>
                                )}
                                {((calendarMatchFilter === 'scheduled' && calScheduledGroups.length === 0) ||
                                  (calendarMatchFilter === 'finished' && calFinishedGroups.length === 0) ||
                                  (calendarMatchFilter === 'all' && calScheduledGroups.length === 0 && calFinishedGroups.length === 0)) && (
                                  <div className="py-8 text-center text-gray-500 text-xs">
                                    <Calendar className="w-8 h-8 mx-auto mb-3 opacity-50" />
                                    Матчей не найдено
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </>
                      ) : (
                        <div className="py-8 text-center text-gray-500 text-xs">
                          <Calendar className="w-8 h-8 mx-auto mb-3 opacity-50" />
                          Матчей не найдено
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'table' && (() => {
                    const isTournament = displayLeagueId ? TOURNAMENT_LEAGUE_IDS.has(displayLeagueId) : false;
                    if ((!displayStandings || displayStandings.length === 0) && (!displayGroupStandings || displayGroupStandings.length === 0)) {
                      return null;
                    }
                    return (
                    <div>
                      {displayLeagueName && (
                        <div className="px-1 mb-3">
                          <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">{displayLeagueName}</span>
                        </div>
                      )}

                      {isTournament && displayLeagueId === '1268' && (
                        <div className="flex gap-0 border-b border-white/10 mb-4" data-testid="cup-path-tabs">
                          {([
                            { id: 'rpl' as const, label: 'Путь РПЛ' },
                            { id: 'regional' as const, label: 'Путь регионов' },
                            { id: 'playoff' as const, label: 'Плей-офф' },
                          ]).map(tab => (
                            <button
                              key={tab.id}
                              data-testid={`cup-path-${tab.id}`}
                              onClick={() => {
                                setCupPath(tab.id as any);
                                setStandingsSubTab(tab.id === 'playoff' ? 'playoff' : 'league_phase');
                              }}
                              className={cn(
                                "px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider transition-colors relative",
                                cupPath === tab.id
                                  ? "text-orange-400"
                                  : "text-muted-foreground hover:text-white"
                              )}
                            >
                              {tab.label}
                              {cupPath === tab.id && (
                                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-orange-400" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                      {isTournament && displayLeagueId !== '1268' && (
                        <div className="flex gap-0 border-b border-white/10 mb-4">
                          {([
                            { id: 'league_phase' as StandingsSubTab, label: 'Групповой турнир' },
                            { id: 'playoff' as StandingsSubTab, label: 'Плей-офф' },
                          ]).map(tab => (
                            <button
                              key={tab.id}
                              data-testid={`standings-subtab-${tab.id}`}
                              onClick={() => setStandingsSubTab(tab.id)}
                              className={cn(
                                "px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider transition-colors relative",
                                standingsSubTab === tab.id
                                  ? "text-orange-400"
                                  : "text-muted-foreground hover:text-white"
                              )}
                            >
                              {tab.label}
                              {standingsSubTab === tab.id && (
                                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-orange-400" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      {(!isTournament || standingsSubTab === 'league_phase') && (() => {
                        const hasGroups = isTournament && displayGroupStandings && displayGroupStandings.length > 0;
                        const teamGroupName = hasGroups
                          ? displayGroupStandings.find((g: any) => g.rows.some((r: any) => String(r.teamId) === String(team.id)))?.groupName
                          : undefined;

                        if (hasGroups) {
                          return (
                            <div className="space-y-6">
                              {(displayLeagueId !== '1268' || cupPath === 'rpl') && (
                                <>
                                  {displayGroupStandings.map((group: any) => {
                                    const isTeamGroup = group.groupName === teamGroupName;
                                    const isDimmed = !!teamGroupName && !isTeamGroup;
                                    return (
                                      <div key={group.groupName} className={cn("rounded-lg border border-white/10 overflow-hidden", isDimmed && "opacity-40")} data-testid={`group-${group.groupName}`}>
                                        <div className="bg-[#1a1d23] px-4 py-2.5 border-b border-white/10" data-testid={`text-group-header-${group.groupName}`}>
                                          <h3 className={cn(
                                            "text-sm font-bold uppercase tracking-wider",
                                            isTeamGroup ? "text-green-400" : "text-orange-400"
                                          )}>{group.groupName}</h3>
                                        </div>
                                        <div className="overflow-x-auto">
                                          <table className="w-full text-sm">
                                            <thead>
                                              <tr className="text-[11px] text-muted-foreground uppercase border-b border-white/5">
                                                <th className="text-left py-2.5 px-2 w-10">#</th>
                                                <th className="text-left py-2.5 px-2">Команда</th>
                                                <th className="text-center py-2.5 px-2 w-10">И</th>
                                                <th className="text-center py-2.5 px-2 w-10">В</th>
                                                <th className="text-center py-2.5 px-2 w-10">Н</th>
                                                <th className="text-center py-2.5 px-2 w-10">П</th>
                                                <th className="text-center py-2.5 px-2 w-10">ЗМ</th>
                                                <th className="text-center py-2.5 px-2 w-10">ПМ</th>
                                                <th className="text-center py-2.5 px-2 w-10 font-bold">О</th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              {(group.rows || []).map((row: any) => {
                                                const isCurrentTeam = String(row.teamId) === String(team.id);
                                                const isTop2 = row.position <= 2;
                                                return (
                                                  <tr
                                                    key={row.teamId || row.position}
                                                    className={cn(
                                                      "border-b border-white/5 transition-colors",
                                                      isCurrentTeam
                                                        ? "bg-blue-500/15"
                                                        : "hover:bg-white/[0.02]"
                                                    )}
                                                    data-testid={`group-row-${row.teamId || row.position}`}
                                                  >
                                                    <td className="py-2.5 px-2">
                                                      <div className="flex items-center gap-1.5">
                                                        <div className={cn(
                                                          "w-0.5 h-5 rounded-full shrink-0",
                                                          isTop2 ? "bg-green-500" : "bg-transparent"
                                                        )} />
                                                        <span className={cn(
                                                          "text-xs font-bold",
                                                          isTop2 ? "text-green-400" : "text-muted-foreground"
                                                        )}>
                                                          {row.position}
                                                        </span>
                                                      </div>
                                                    </td>
                                                    <td className="py-2.5 px-2">
                                                      <Link href={`/team/${row.teamId}?leagueId=${displayLeagueId}`}>
                                                        <div className={cn(
                                                          "flex items-center gap-3 hover:text-accent transition-colors",
                                                          isCurrentTeam ? "font-bold" : ""
                                                        )}>
                                                          <TeamLogo teamName={row.teamName} logoUrl={row.teamId ? `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png` : undefined} size="md" />
                                                          <span className={cn(
                                                            "font-medium",
                                                            isCurrentTeam ? "text-white font-bold" : "text-white"
                                                          )}>{row.teamName}</span>
                                                        </div>
                                                      </Link>
                                                    </td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.played}</td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.won}</td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.drawn}</td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.lost}</td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.goalsFor}</td>
                                                    <td className="text-center py-2.5 px-2 text-muted-foreground">{row.goalsAgainst}</td>
                                                    <td className="text-center py-2.5 px-2 font-bold text-white">{row.points}</td>
                                                  </tr>
                                                );
                                              })}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    );
                                  })}
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground pt-3 pb-1">
                                    <div className="w-0.5 h-4 rounded-full bg-green-500" />
                                    <span>{displayLeagueId === '1268' ? 'Выход в 1/8 финала' : 'Выход в плей-офф'}</span>
                                  </div>
                                </>
                              )}

                              {displayLeagueId === '1268' && cupPath === 'regional' && tournamentFixtures && (() => {
                                const isR0 = (m: any) => !m.round || m.round === 0;
                                const roundDefs: { label: string; filter: (m: any) => boolean }[] = [
                                  { label: 'Раунд 1', filter: m => isR0(m) && m.date >= '2025-08-01' && m.date < '2025-08-15' },
                                  { label: 'Раунд 2', filter: m => isR0(m) && m.date >= '2025-08-15' && m.date < '2025-09-05' },
                                  { label: 'Раунд 3', filter: m => isR0(m) && m.date >= '2025-09-05' && m.date < '2025-09-20' },
                                  { label: 'Раунд 4', filter: m => Number(m.round) === 10 && m.date >= '2025-09-01' },
                                  { label: 'Раунд 5', filter: m => Number(m.round) === 11 && m.date >= '2025-10-01' },
                                  { label: 'Раунд 6', filter: m => Number(m.round) === 12 && m.date >= '2025-10-01' },
                                  { label: 'Стыковые матчи', filter: m => Number(m.round) === 122 && m.date >= '2025-11-01' },
                                ];
                                const subRounds: { label: string; matches: any[] }[] = [];
                                for (const def of roundDefs) {
                                  const matches = tournamentFixtures.filter(def.filter).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
                                  if (matches.length > 0) subRounds.push({ label: def.label, matches });
                                }
                                if (subRounds.length === 0) return null;

                                const groupByDate = (matches: any[]) => {
                                  const dateMap: Record<string, { ts: number; matches: any[] }> = {};
                                  matches.forEach((m: any) => {
                                    const dateObj = m.date ? new Date(m.date) : null;
                                    const d = dateObj && !isNaN(dateObj.getTime())
                                      ? dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
                                      : 'Дата не указана';
                                    if (!dateMap[d]) dateMap[d] = { ts: dateObj?.getTime() || 0, matches: [] };
                                    dateMap[d].matches.push(m);
                                  });
                                  return Object.entries(dateMap).sort((a, b) => a[1].ts - b[1].ts);
                                };

                                return (
                                  <div data-testid="regional-path">
                                    <div className="space-y-4">
                                      {subRounds.map(({ label, matches }) => {
                                        const dateGroups = groupByDate(matches);
                                        return (
                                          <div key={label} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
                                            <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                                              <span className="text-sm font-semibold text-gray-300">{label}</span>
                                            </div>
                                            {dateGroups.map(([date, { matches: dateMatches }]) => (
                                              <div key={date}>
                                                <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                                                  <span className="text-[11px] text-gray-500">{date}</span>
                                                </div>
                                                <div className="divide-y divide-white/5">
                                                  {dateMatches.map((match: any, index: number) => (
                                                    <MatchRow
                                                      key={match.id}
                                                      match={match}
                                                      isLast={index === dateMatches.length - 1}
                                                      hideOdds={true}
                                                      hideDate={true}
                                                    />
                                                  ))}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        }

                        return (
                          <>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm" data-testid="standings-table">
                                <thead>
                                  <tr className="text-[11px] text-muted-foreground uppercase border-b border-white/5">
                                    <th className="text-left py-3 px-2 w-10">#</th>
                                    <th className="text-left py-3 px-2">Команда</th>
                                    <th className="text-center py-3 px-2 w-20">Ф</th>
                                    <th className="text-center py-3 px-2 w-10">И</th>
                                    <th className="text-center py-3 px-2 w-10">В</th>
                                    <th className="text-center py-3 px-2 w-10">Н</th>
                                    <th className="text-center py-3 px-2 w-10">П</th>
                                    <th className="text-center py-3 px-2 w-10">ЗМ</th>
                                    <th className="text-center py-3 px-2 w-10">ПМ</th>
                                    <th className="text-center py-3 px-2 w-12">РМ</th>
                                    <th className="text-center py-3 px-2 w-10">О</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {displayStandings.map((row: any) => {
                                    const isCurrentTeam = String(row.teamId) === String(team.id);
                                    const promo = row.promotion;
                                    const promoName = (promo?.name || '').toLowerCase();
                                    const promoShort = (promo?.shortName || '').toLowerCase();
                                    let zone = '';
                                    if (promoShort === 'rel') zone = 'relegated';
                                    else if (promoShort === 'pro') zone = 'qualified';
                                    else if (promoName === 'playoffs') zone = 'qualified';
                                    else if (promoName.includes('qualification')) zone = 'playoff';
                                    else if (promoShort === 'playoff' || promoName.includes('playoff')) zone = 'playoff';
                                    else if (!promo && row.position >= 25 && displayStandings.length >= 25) {
                                      const hasAnyPromo = displayStandings.some((s: any) => s.promotion);
                                      if (hasAnyPromo) zone = 'eliminated';
                                    }
                                    return (
                                      <tr
                                        key={row.teamId}
                                        className={cn(
                                          "border-b border-white/5 transition-colors",
                                          isCurrentTeam ? "bg-blue-500/15" : "hover:bg-white/[0.02]"
                                        )}
                                        data-testid={`standings-row-${row.teamId}`}
                                      >
                                        <td className="py-3 px-2">
                                          <div className="flex items-center gap-1.5">
                                            <div className={cn(
                                              "w-0.5 h-5 rounded-full shrink-0",
                                              zone === 'qualified' ? "bg-green-500" :
                                              zone === 'playoff' ? "bg-amber-500" :
                                              (zone === 'eliminated' || zone === 'relegated') ? "bg-red-500" :
                                              "bg-transparent"
                                            )} />
                                            <span className={cn(
                                              "text-xs font-bold",
                                              zone === 'qualified' ? "text-green-400" :
                                              zone === 'playoff' ? "text-amber-400" :
                                              (zone === 'eliminated' || zone === 'relegated') ? "text-red-400" :
                                              "text-muted-foreground"
                                            )}>
                                              {row.position}
                                            </span>
                                          </div>
                                        </td>
                                        <td className="py-3 px-2">
                                          <Link href={`/team/${row.teamId}?leagueId=${displayLeagueId}`}>
                                            <div className={cn(
                                              "flex items-center gap-3 hover:text-accent transition-colors",
                                              isCurrentTeam ? "font-bold" : ""
                                            )}>
                                              <TeamLogo teamName={row.teamName} logoUrl={row.teamId ? `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png` : undefined} size="md" />
                                              <span className={cn(
                                                "font-medium",
                                                isCurrentTeam ? "text-white font-bold" : "text-white"
                                              )}>{row.teamName}</span>
                                            </div>
                                          </Link>
                                        </td>
                                        <td className="py-3 px-2">
                                          <div className="flex items-center justify-center gap-1" data-testid={`form-dots-${row.position}`}>
                                            {(standingsTeamForm?.[String(row.teamId)] || []).map((result: string, i: number) => (
                                              <div
                                                key={i}
                                                className={cn(
                                                  "w-2 h-2 rounded-full",
                                                  result === 'W' ? "bg-green-500" :
                                                  result === 'L' ? "bg-red-500" :
                                                  "bg-amber-500"
                                                )}
                                              />
                                            ))}
                                          </div>
                                        </td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.played}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.won}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.drawn}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.lost}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalsFor}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalsAgainst}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}</td>
                                        <td className="text-center py-3 px-2 font-bold text-white">{row.points}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground pt-3 pb-1">
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-green-500" />
                                <span>{isTournament ? 'Плей-офф' : 'Выход в еврокубки'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-amber-500" />
                                <span>{isTournament ? 'Квал. плей-офф' : 'Стыковые матчи'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-red-500" />
                                <span>Вылет</span>
                              </div>
                            </div>
                          </>
                        );
                      })()}

                      {isTournament && standingsSubTab === 'playoff' && (() => {
                        const bMatchesMerged = (() => {
                          const map = new Map<string, any>();
                          const tf = tournamentFixtures || [];
                          const am = allMatches.filter(m => String(m.leagueId) === displayLeagueId);
                          for (const m of tf) { if (m.id) map.set(String(m.id), m); }
                          for (const m of am) { if (m.id && !map.has(String(m.id))) map.set(String(m.id), m); }
                          return Array.from(map.values());
                        })();
                        const bMatches = bMatchesMerged;
                        return (
                          <>
                            {displayLeagueId === '1268' && (
                              <div className="text-center py-3">
                                <span className="text-lg font-bold text-muted-foreground">Путь РПЛ</span>
                              </div>
                            )}
                            <PlayoffBracket standings={displayStandings!} matches={bMatches} highlightTeamId={team.id} leagueId={displayLeagueId} hasGroupStage={displayGroupStandings.length > 0} groupStandings={displayGroupStandings} />
                            {displayLeagueId === '1268' && (
                              <>
                                <div className="text-center py-3">
                                  <span className="text-lg font-bold text-muted-foreground">Путь регионов</span>
                                </div>
                                <PlayoffBracket standings={displayStandings!} matches={bMatches} highlightTeamId={team.id} leagueId={displayLeagueId} hasGroupStage={displayGroupStandings.length > 0} groupStandings={displayGroupStandings} regionalMode />
                              </>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    );
                  })()}

                  {activeTab === 'squad' && (() => {
                    const posOrder: Record<string, number> = { Goalkeeper: 0, Defender: 1, Midfielder: 2, Forward: 3 };
                    const allPlayers = [...(team.squad || [])].sort((a, b) => {
                      const pa = posOrder[a.position || ''] ?? 4;
                      const pb = posOrder[b.position || ''] ?? 4;
                      if (pa !== pb) return pa - pb;
                      return (parseInt(a.shirtNumber || '999') - parseInt(b.shirtNumber || '999'));
                    });
                    return (
                    <div>
                      {allPlayers.length > 0 ? (
                        <ul className="space-y-0">
                          {allPlayers.map((player) => {
                            const isGk = player.position === 'Goalkeeper';
                            const age = calculateAge(player.birthdate || '');
                            const isExpanded = expandedPlayerId === player.id;
                            const hasDetails = player.height || player.weight || player.foot || age || player.marketValue || player.memberSince || player.stats || player.birthdate || player.country;
                            return (
                              <li key={player.id} data-testid={`row-player-${player.id}`}>
                                <div
                                  className={cn(
                                    "flex justify-between items-center py-2.5 px-2 border-b border-white/[0.04] transition-colors",
                                    hasDetails && "cursor-pointer hover:bg-white/[0.03]"
                                  )}
                                  onClick={() => hasDetails && setExpandedPlayerId(isExpanded ? null : player.id)}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
                                      <svg viewBox="0 0 40 36" className="w-full h-full">
                                        <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 33 L31 33 L31 14 L35 16 L39 14 L38 8 L30 3 L27 2 L23 6 Q20 8 17 6 Z" fill={isGk ? '#d97706' : '#1d4ed8'} stroke={isGk ? '#fcd34d' : '#93c5fd'} strokeWidth="0.7" strokeLinejoin="round" />
                                        <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 6 Z" fill={isGk ? '#f59e0b' : '#2563eb'} />
                                        <path d="M27 2 L30 3 L38 8 L39 14 L35 16 L31 14 L31 6 Z" fill={isGk ? '#f59e0b' : '#2563eb'} />
                                        <path d="M13 2 L17 6 Q20 8 23 6 L27 2 L24 1 Q20 0 16 1 Z" fill={isGk ? '#92400e' : '#1e3a8a'} stroke={isGk ? '#fcd34d' : '#93c5fd'} strokeWidth="0.5" />
                                      </svg>
                                      <span className="absolute top-[8px] text-[7px] font-extrabold text-white" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}>{player.shirtNumber || '-'}</span>
                                    </div>
                                    {player.country && (
                                      <img src={`https://flagcdn.com/16x12/${getCountryFlagCode(player.country)}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                    )}
                                    <span className="text-white font-semibold text-sm truncate">{player.name}</span>
                                  </div>
                                  <span className="text-[11px] text-gray-500 shrink-0 ml-2">{positionSingularRu(player.position)}</span>
                                </div>
                                {isExpanded && (
                                  <div className="bg-white/[0.02] border-b border-white/[0.04] px-4 py-3 space-y-3">
                                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
                                      {player.birthdate && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Дата рождения</span>
                                          <span className="text-gray-300">{new Date(player.birthdate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
                                        </div>
                                      )}
                                      {age && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Возраст</span>
                                          <span className="text-gray-300">{age} лет</span>
                                        </div>
                                      )}
                                      {player.country && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Страна</span>
                                          <span className="text-gray-300 flex items-center gap-1.5">
                                            <img src={`https://flagcdn.com/16x12/${getCountryFlagCode(player.country)}.png`} alt="" className="w-3.5 h-2.5 rounded-[1px] object-cover opacity-80 inline" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                            {getCountryNameRu(player.country)}
                                          </span>
                                        </div>
                                      )}
                                      {player.height && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Рост</span>
                                          <span className="text-gray-300">{player.height} см</span>
                                        </div>
                                      )}
                                      {player.weight && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Вес</span>
                                          <span className="text-gray-300">{player.weight} кг</span>
                                        </div>
                                      )}
                                      {player.foot && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Нога</span>
                                          <span className="text-gray-300">{footRu(player.foot)}</span>
                                        </div>
                                      )}
                                      {player.marketValue && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">Стоимость</span>
                                          <span className="text-gray-300">{formatMarketValue(player.marketValue)}</span>
                                        </div>
                                      )}
                                      {player.memberSince && (
                                        <div className="flex justify-between">
                                          <span className="text-gray-500">В клубе с</span>
                                          <span className="text-gray-300">{new Date(player.memberSince).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span>
                                        </div>
                                      )}
                                    </div>
                                    {player.stats && (
                                      <>
                                        <div className="border-t border-white/[0.06] pt-2">
                                          <span className="text-[10px] text-gray-500 uppercase tracking-wider">Статистика сезона</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 text-xs">
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-white font-semibold">{player.stats.appearances}</div>
                                            <div className="text-gray-500 text-[10px]">Матчи</div>
                                          </div>
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-white font-semibold">{player.stats.minutesPlayed}'</div>
                                            <div className="text-gray-500 text-[10px]">Минуты</div>
                                          </div>
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-white font-semibold">{player.stats.goals}</div>
                                            <div className="text-gray-500 text-[10px]">Голы</div>
                                          </div>
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-white font-semibold">{player.stats.assists}</div>
                                            <div className="text-gray-500 text-[10px]">Ассисты</div>
                                          </div>
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-amber-400 font-semibold">{player.stats.yellowCards}</div>
                                            <div className="text-gray-500 text-[10px]">ЖК</div>
                                          </div>
                                          <div className="bg-white/[0.03] rounded px-2 py-1.5 text-center">
                                            <div className="text-red-400 font-semibold">{player.stats.redCards}</div>
                                            <div className="text-gray-500 text-[10px]">КК</div>
                                          </div>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="py-8 text-center text-gray-500 text-xs">
                          <Users className="w-8 h-8 mx-auto mb-3 opacity-50" />
                          Данные о составе недоступны
                        </div>
                      )}
                    </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            <aside className="w-72 hidden xl:block h-fit space-y-4">
              {team.squad && team.squad.length > 0 && (
                <div className="bg-secondary/50 rounded-xl p-4 border border-white/5">
                  <h4 className="text-xs font-semibold text-gray-300 mb-3 flex items-center gap-2 uppercase tracking-wider">
                    <Shirt className="w-3.5 h-3.5 text-gray-500" />
                    Состав команды
                  </h4>
                  <div className="space-y-2">
                    {Object.entries(groupedPlayers).map(([position, players]) => {
                      if (players.length === 0) return null;
                      return (
                        <div key={position} className="flex items-center justify-between py-1">
                          <span className="text-xs text-gray-400">{positionNameRu(position)}</span>
                          <span className="text-xs font-bold text-white bg-white/10 px-2 py-0.5 rounded">{players.length}</span>
                        </div>
                      );
                    })}
                    <div className="pt-2 mt-1 border-t border-white/5 flex items-center justify-between">
                      <span className="text-xs text-gray-300 font-medium">Всего игроков</span>
                      <span className="text-xs font-bold text-primary">{team.squad.length}</span>
                    </div>
                  </div>
                </div>
              )}

            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
