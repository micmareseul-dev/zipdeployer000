import afcLogo from "@/assets/images/afc-logo.png";

const AFC_KEYWORDS = ['афк', 'afc'];

function isAfcLeague(leagueName: string): boolean {
  const lower = leagueName.toLowerCase();
  return AFC_KEYWORDS.some(kw => lower.includes(kw));
}

function resolveGbSubdivision(leagueName: string): string {
  const lower = leagueName.toLowerCase();
  if (lower.startsWith('шотландия') || lower.includes('шотланд')) return 'gb-sct';
  if (lower.startsWith('уэльс') || lower.includes('уэльс')) return 'gb-wls';
  if (lower.includes('северная ирландия') || lower.includes('сев. ирландия')) return 'gb-nir';
  return 'gb-eng';
}

interface LeagueFlagProps {
  leagueName: string;
  countryCode: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function LeagueFlag({ leagueName, countryCode, size = 'md', className = '' }: LeagueFlagProps) {
  if (isAfcLeague(leagueName)) {
    const sizeMap = { sm: 14, md: 18, lg: 24 };
    const px = sizeMap[size];
    return (
      <img
        src={afcLogo}
        alt="AFC"
        data-testid="img-afc-logo"
        className={`rounded-sm object-contain ${className}`}
        style={{ width: px, height: px }}
      />
    );
  }

  const flagCode = countryCode.toLowerCase() === 'gb'
    ? resolveGbSubdivision(leagueName)
    : countryCode;

  return (
    <span className={`fi fi-${flagCode} fis flag-icon flag-${size} ${className}`}></span>
  );
}
