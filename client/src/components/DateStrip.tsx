import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DateStrip() {
  const days = [
    { day: '18', label: 'ВТ' },
    { day: '19', label: 'СР' },
    { day: '20', label: 'ЧТ' },
    { day: '21', label: 'СЕГОДНЯ', active: true },
    { day: '22', label: 'СБ' },
    { day: '23', label: 'ВС' },
    { day: '24', label: 'ПН' },
  ];

  return (
    <div className="bg-card border-b border-border py-2 mb-4">
      <div className="container mx-auto px-4 flex items-center justify-between">
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {days.map((d, i) => (
            <button
              key={i}
              className={`
                flex flex-col items-center justify-center w-14 h-12 rounded-md text-xs font-medium transition-all
                ${d.active 
                  ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20 scale-105" 
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                }
              `}
            >
              <span className="opacity-70 text-[10px] uppercase tracking-wider">{d.label}</span>
              <span className="text-sm font-bold">{d.day}</span>
            </button>
          ))}
          <button className="flex flex-col items-center justify-center w-14 h-12 rounded-md text-muted-foreground hover:bg-white/5 hover:text-foreground transition-all ml-2">
             <CalendarDays className="h-5 w-5 mb-1" />
             <span className="text-[10px]">КАЛЕНДАРЬ</span>
          </button>
        </div>

        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-primary">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
