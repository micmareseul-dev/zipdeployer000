import { useState, useEffect } from "react";

export function AgeGate() {
  const [isVisible, setIsVisible] = useState(false);
  const [isChecked, setIsChecked] = useState(false);

  useEffect(() => {
    const ageVerified = localStorage.getItem('ageVerified');
    if (!ageVerified) {
      setIsVisible(true);
    }
  }, []);

  const handleConfirm = () => {
    if (isChecked) {
      localStorage.setItem('ageVerified', 'true');
      setIsVisible(false);
    }
  };

  if (!isVisible) return null;

  return (
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85"
      data-testid="age-gate-overlay"
    >
      <div className="bg-gradient-to-b from-primary to-green-600 rounded-xl shadow-2xl shadow-primary/20 max-w-[280px] w-full mx-4 overflow-hidden">
        <div className="p-5 text-center">
          <div className="inline-block bg-background text-primary font-black text-2xl px-4 py-1 rounded-lg mb-3 border border-primary/30">
            18+
          </div>
          
          <p className="text-white/90 text-xs leading-relaxed">
            Чрезмерное увлечение азартными играми может вызвать зависимость.
          </p>
        </div>
        
        <div className="bg-background/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-3 border-t border-white/10">
          <label className="flex items-center gap-2 cursor-pointer text-white text-sm">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(e) => setIsChecked(e.target.checked)}
              className="w-4 h-4 rounded border-primary/50 bg-background text-primary focus:ring-primary cursor-pointer accent-primary"
              data-testid="age-gate-checkbox"
            />
            Мне есть 18 лет
          </label>
          
          <button
            onClick={handleConfirm}
            disabled={!isChecked}
            className={`px-6 py-2 rounded-lg text-sm font-medium transition-all ${
              isChecked 
                ? 'bg-primary hover:bg-primary/90 text-white cursor-pointer shadow-lg shadow-primary/30' 
                : 'bg-secondary text-gray-500 cursor-not-allowed'
            }`}
            data-testid="age-gate-confirm"
          >
            Войти
          </button>
        </div>
      </div>
    </div>
  );
}
