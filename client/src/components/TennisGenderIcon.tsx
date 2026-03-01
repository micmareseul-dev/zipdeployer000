interface TennisGenderIconProps {
  leagueName: string;
  size?: number;
  className?: string;
}

type TennisCategory = 'men-singles' | 'men-doubles' | 'women-singles' | 'women-doubles' | 'unknown';

function detectCategory(name: string): TennisCategory {
  const lower = name.toLowerCase();
  const trimmed = name.trim();
  const isDoubles = lower.includes('- мп') || lower.includes('- жп') || / мд$/i.test(trimmed) || / вд$/i.test(trimmed) || lower.includes(' мд') || lower.includes(' вд') || lower.includes('doubles') || lower.includes('парн');
  const isMen = /^(atp|атр|m\d|м\d|утр|челленджер)/i.test(trimmed) || lower.includes('- мп') || / мд$/i.test(trimmed) || lower.includes(' мд') || lower.includes('davis') || lower.includes('кубок дэвиса');
  const isWomen = /^(wta|w\d|в\d)/i.test(trimmed) || lower.includes('- жп') || / вд$/i.test(trimmed) || lower.includes(' вд') || lower.includes('fed cup') || lower.includes('кубок бж') || lower.includes('- женщины');

  if (isWomen && isDoubles) return 'women-doubles';
  if (isWomen) return 'women-singles';
  if (isMen && isDoubles) return 'men-doubles';
  if (isMen) return 'men-singles';
  return 'unknown';
}

function MaleSingle({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="20" cy="6" r="4" fill="currentColor" />
      <path d="M16 12h8v10h-8z" fill="currentColor" />
      <line x1="17.5" y1="22" x2="15" y2="36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <line x1="22.5" y1="22" x2="25" y2="36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <line x1="15.5" y1="15" x2="10" y2="23" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="24.5" y1="15" x2="30" y2="9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="32" cy="7.5" rx="3" ry="3" stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function MaleDouble({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="6" r="3.5" fill="currentColor" />
      <path d="M12.5 11.5h7v9h-7z" fill="currentColor" />
      <line x1="14" y1="20.5" x2="12" y2="33" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="18" y1="20.5" x2="20" y2="33" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="12" y1="14" x2="7" y2="21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="14" x2="25" y2="9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="27" cy="7.5" rx="2.5" ry="2.5" stroke="currentColor" strokeWidth="1.3" fill="none" />

      <circle cx="40" cy="6" r="3.5" fill="currentColor" />
      <path d="M36.5 11.5h7v9h-7z" fill="currentColor" />
      <line x1="38" y1="20.5" x2="36" y2="33" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="42" y1="20.5" x2="44" y2="33" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="36" y1="14" x2="31" y2="21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="44" y1="14" x2="49" y2="9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="51" cy="7.5" rx="2.5" ry="2.5" stroke="currentColor" strokeWidth="1.3" fill="none" />
    </svg>
  );
}

function FemaleSingle({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="20" cy="6.5" r="4.5" fill="currentColor" />
      <path d="M20 12.5c-3 0-5.5 2-5.5 4.5v5l-1 6h4l1.5 8h2l1.5-8h4l-1-6v-5c0-2.5-2.5-4.5-5.5-4.5z" fill="currentColor" />
      <path d="M14.5 24h11" stroke="currentColor" strokeWidth="1.2" />
      <line x1="14" y1="18" x2="10" y2="24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="26" y1="18" x2="30" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="32" cy="10" rx="3" ry="3" stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function FemaleDouble({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="6.5" r="4" fill="currentColor" />
      <path d="M16 12c-2.5 0-4.5 1.8-4.5 4v4.5l-.8 5h3.3l1.2 7.5h1.6l1.2-7.5h3.3l-.8-5V16c0-2.2-2-4-4.5-4z" fill="currentColor" />
      <path d="M11.5 22.5h9" stroke="currentColor" strokeWidth="1" />
      <line x1="11" y1="17.5" x2="7" y2="23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="21" y1="17.5" x2="25" y2="12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="27" cy="10" rx="2.5" ry="2.5" stroke="currentColor" strokeWidth="1.3" fill="none" />

      <circle cx="40" cy="6.5" r="4" fill="currentColor" />
      <path d="M40 12c-2.5 0-4.5 1.8-4.5 4v4.5l-.8 5h3.3l1.2 7.5h1.6l1.2-7.5h3.3l-.8-5V16c0-2.2-2-4-4.5-4z" fill="currentColor" />
      <path d="M35.5 22.5h9" stroke="currentColor" strokeWidth="1" />
      <line x1="35" y1="17.5" x2="31" y2="23" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="45" y1="17.5" x2="49" y2="12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="51" cy="10" rx="2.5" ry="2.5" stroke="currentColor" strokeWidth="1.3" fill="none" />
    </svg>
  );
}

export function TennisGenderIcon({ leagueName, size = 20, className = '' }: TennisGenderIconProps) {
  const category = detectCategory(leagueName);
  if (category === 'unknown') return null;

  const wrapClass = `inline-flex items-center shrink-0 ${className}`;
  const doubleSize = Math.round(size * 1.4);

  switch (category) {
    case 'men-singles':
      return <span className={wrapClass} title="Мужской одиночный"><MaleSingle size={size} /></span>;
    case 'men-doubles':
      return <span className={wrapClass} title="Мужской парный"><MaleDouble size={doubleSize} /></span>;
    case 'women-singles':
      return <span className={wrapClass} title="Женский одиночный"><FemaleSingle size={size} /></span>;
    case 'women-doubles':
      return <span className={wrapClass} title="Женский парный"><FemaleDouble size={doubleSize} /></span>;
    default:
      return null;
  }
}
