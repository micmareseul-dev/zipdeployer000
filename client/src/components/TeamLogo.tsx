import { useState } from 'react';
import { cn } from '@/lib/utils';

const TEAM_COLORS = [
  '#3B82F6', '#EF4444', '#22C55E', '#F59E0B',
  '#8B5CF6', '#EC4899', '#06B6D4', '#F97316',
  '#14B8A6', '#A855F7', '#F43F5E', '#0EA5E9'
];

export function getTeamColor(teamName: string): string {
  const hash = teamName.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
  return TEAM_COLORS[hash % TEAM_COLORS.length];
}

interface TeamLogoProps {
  teamName: string;
  logoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses = {
  xs: 'w-4 h-4 text-[6px]',
  sm: 'w-5 h-5 text-[7px]',
  md: 'w-6 h-6 text-[8px]',
  lg: 'w-8 h-8 text-xs',
  xl: 'w-10 h-10 text-sm',
};

export function TeamLogo({ teamName, logoUrl, size = 'md', className }: TeamLogoProps) {
  const [hasError, setHasError] = useState(false);

  if (logoUrl && !hasError) {
    return (
      <img
        src={logoUrl}
        alt={teamName}
        loading="lazy"
        decoding="async"
        className={cn(sizeClasses[size], 'object-contain rounded-full bg-white/5 shrink-0', className)}
        onError={() => setHasError(true)}
      />
    );
  }

  // Fallback: colored circle with initials
  const initials = teamName.substring(0, 2).toUpperCase();

  return (
    <div
      className={cn(
        sizeClasses[size],
        'rounded-full flex items-center justify-center text-white font-bold shrink-0',
        className
      )}
      style={{ backgroundColor: getTeamColor(teamName) }}
    >
      {initials}
    </div>
  );
}
