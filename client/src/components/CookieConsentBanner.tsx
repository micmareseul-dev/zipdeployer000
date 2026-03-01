import { useState, useEffect } from 'react';
import { Cookie, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hasCookieConsent, setCookieConsent } from '@/lib/cookies';

export function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Show banner if consent hasn't been given yet
    // Small delay to avoid flash on page load
    const timer = setTimeout(() => {
      if (!hasCookieConsent()) {
        setIsVisible(true);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, []);

  const handleAccept = () => {
    setCookieConsent(true);
    setIsVisible(false);
    // Reload to apply cookie storage
    window.location.reload();
  };

  const handleDecline = () => {
    setCookieConsent(false);
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 md:p-6 animate-in slide-in-from-bottom duration-300">
      <div className="max-w-4xl mx-auto bg-slate-900/95 backdrop-blur-md border border-white/10 rounded-xl shadow-2xl p-4 md:p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
          {/* Icon and Text */}
          <div className="flex items-start gap-3 flex-1">
            <div className="p-2 bg-accent/20 rounded-lg shrink-0">
              <Cookie className="h-5 w-5 text-accent" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">
                Мы используем cookies
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Мы используем файлы cookie для сохранения ваших избранных команд и турниров.
                Это позволяет нам обеспечить лучший пользовательский опыт.
                Никакие персональные данные не передаются третьим лицам.
              </p>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDecline}
              className="flex-1 md:flex-none text-xs text-muted-foreground hover:text-white"
            >
              Отклонить
            </Button>
            <Button
              size="sm"
              onClick={handleAccept}
              className="flex-1 md:flex-none text-xs bg-accent hover:bg-accent/90 text-white"
            >
              Принять
            </Button>
          </div>

          {/* Close button for mobile */}
          <button
            onClick={handleDecline}
            className="absolute top-2 right-2 md:hidden p-1 text-muted-foreground hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
