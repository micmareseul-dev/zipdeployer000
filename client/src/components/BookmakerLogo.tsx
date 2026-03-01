import { useState } from "react";

const BOOKMAKER_DOMAINS: Record<string, string> = {
  'bet365': 'bet365.com',
  '1xbet': '1xbet.com',
  'fonbet': 'fonbet.com',
  'pinnaclesports': 'pinnacle.com',
  'pinnacle': 'pinnacle.com',
  'williamhill': 'williamhill.com',
  'bwin': 'bwin.com',
  'unibet': 'unibet.com',
  'betsson': 'betsson.com',
  'ladbrokes': 'ladbrokes.com',
  'betfair': 'betfair.com',
  'cashpoint': 'cashpoint.com',
  'cloudbet': 'cloudbet.com',
  'coral': 'coral.co.uk',
  'marathonbet': 'marathonbet.com',
  'marathon': 'marathonbet.com',
  'betway': 'betway.com',
  'paddy power': 'paddypower.com',
  'paddypower': 'paddypower.com',
  '888sport': '888sport.com',
  'betclic': 'betclic.com',
  'betano': 'betano.com',
  'tipico': 'tipico.com',
  'sportingbet': 'sportingbet.com',
  'interwetten': 'interwetten.com',
  'betvictor': 'betvictor.com',
  'nordicbet': 'nordicbet.com',
  'betcris': 'betcris.com',
  'sbobet': 'sbobet.com',
  'dafabet': 'dafabet.com',
  'parimatch': 'parimatch.com',
  'leon': 'leon.bet',
  'melbet': 'melbet.com',
  'mostbet': 'mostbet.com',
  'betwinner': 'betwinner.com',
  '10bet': '10bet.com',
  'betfred': 'betfred.com',
  'bodog': 'bodog.com',
  'bovada': 'bovada.lv',
  'draftkings': 'draftkings.com',
  'fanduel': 'fanduel.com',
  'betmgm': 'betmgm.com',
  'coolbet': 'coolbet.com',
  'suprabets': 'suprabets.com',
  'betathome': 'betat.com',
  'bet-at-home': 'bet-at-home.com',
  'winline': 'winline.ru',
  'olimp': 'olimp.bet',
  'ligastavok': 'ligastavok.ru',
  'baltbet': 'baltbet.ru',
  'tennisi': 'tennisi.com',
  'betboom': 'betboom.ru',
  'pari': 'pari.ru',
};

function getDomain(name: string): string | null {
  const key = name.toLowerCase().replace(/[\s\-_.]+/g, '');
  if (BOOKMAKER_DOMAINS[key]) return BOOKMAKER_DOMAINS[key];
  const keyWithSpaces = name.toLowerCase().trim();
  if (BOOKMAKER_DOMAINS[keyWithSpaces]) return BOOKMAKER_DOMAINS[keyWithSpaces];
  for (const [k, v] of Object.entries(BOOKMAKER_DOMAINS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return null;
}

interface BookmakerLogoProps {
  name: string;
  size?: number;
  className?: string;
}

export function BookmakerLogo({ name, size = 16, className = '' }: BookmakerLogoProps) {
  const [hasError, setHasError] = useState(false);
  const domain = getDomain(name);

  if (!domain || hasError) {
    return (
      <div
        className={`shrink-0 rounded-sm bg-white/10 flex items-center justify-center text-[9px] font-bold text-gray-400 ${className}`}
        style={{ width: size * 2, height: size }}
      >
        {name.charAt(0).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=${size * 2}`}
      alt={name}
      width={size * 2}
      height={size}
      className={`shrink-0 rounded-sm object-contain ${className}`}
      style={{ width: size * 2, height: size }}
      onError={() => setHasError(true)}
      loading="lazy"
    />
  );
}
