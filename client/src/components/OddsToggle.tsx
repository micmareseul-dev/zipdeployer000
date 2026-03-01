import { cn } from '@/lib/utils';
import { useSettings } from '@/context/SettingsContext';

export function OddsToggle() {
  const { settings, toggleShowOdds } = useSettings();

  return (
    <button
      onClick={toggleShowOdds}
      className={cn(
        "w-7 h-7 rounded-full flex items-center justify-center border transition-all duration-200 cursor-pointer shrink-0",
        settings.display.showOdds
          ? "bg-accent border-accent text-white shadow-[0_0_10px_rgba(14,165,233,0.4)]"
          : "bg-transparent border-muted-foreground text-muted-foreground hover:border-white hover:text-white"
      )}
      data-testid="toggle-odds"
      title="Показать коэффициенты"
    >
      <span className="italic text-sm leading-none" style={{ fontFamily: "'Georgia', 'Times New Roman', serif" }}>k</span>
    </button>
  );
}
