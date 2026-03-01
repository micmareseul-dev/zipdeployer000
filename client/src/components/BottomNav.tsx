import { Link, useLocation } from "wouter";
import { Home, Radio, Calendar, CheckCircle, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import { Switch } from "@/components/ui/switch";

export function BottomNav() {
  const [location] = useLocation();
  const { settings, toggleShowOdds } = useSettings();

  // Detect current sport from URL for sport-aware navigation
  const sportPrefix = location.startsWith('/tennis') ? '/tennis'
    : location.startsWith('/basketball') ? '/basketball'
    : location.startsWith('/hockey') ? '/hockey'
    : '';

  const tabs = [
    { name: "Все", href: sportPrefix || "/", icon: Home },
    { name: "Live", href: `${sportPrefix}/live`, icon: Radio },
    { name: "Скоро", href: `${sportPrefix}/schedule`, icon: Calendar },
    { name: "Итоги", href: `${sportPrefix}/finished`, icon: CheckCircle },
    { name: "Избр.", href: `${sportPrefix}/favorites`, icon: Star },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-secondary border-t border-white/10 md:hidden">
      <div className="flex items-center justify-around h-14">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = location === tab.href;

          return (
            <Link key={tab.name} href={tab.href}>
              <button
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 px-2 py-1 transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium">{tab.name}</span>
              </button>
            </Link>
          );
        })}
        
        {/* Odds Toggle */}
        <div className="flex flex-col items-center justify-center gap-0.5 px-2 py-1 transition-colors">
          <Switch
            checked={settings.display.showOdds}
            onCheckedChange={toggleShowOdds}
            className="data-[state=checked]:bg-primary h-5 w-9"
          />
          <span className={cn(
            "text-[10px] font-medium",
            settings.display.showOdds ? "text-primary" : "text-muted-foreground"
          )}>Коэфф.</span>
        </div>
      </div>
    </div>
  );
}
