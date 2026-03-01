import { useMemo, useCallback } from "react";
import { format, addDays, subDays, isSameDay, differenceInCalendarDays } from "date-fns";
import { ru } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DateSelectorProps {
  selectedDate: Date;
  onDateChange: (date: Date) => void;
  today?: Date;
}

export function DateSelector({
  selectedDate,
  onDateChange,
  today: todayProp,
}: DateSelectorProps) {
  const today = useMemo(() => todayProp || new Date(), [todayProp]);

  const baseOffset = useMemo(() => differenceInCalendarDays(selectedDate, today), [selectedDate, today]);

  const VISIBLE = 4;
  const startOffset = baseOffset - 1;

  const days = useMemo(() => {
    return Array.from({ length: VISIBLE }, (_, i) => {
      const date = addDays(today, startOffset + i);
      return {
        date,
        dayName: format(date, 'EEEEEE', { locale: ru }).toUpperCase(),
        dateStr: format(date, 'dd.MM'),
        isToday: isSameDay(date, today),
        isSelected: isSameDay(date, selectedDate),
      };
    });
  }, [today, selectedDate, startOffset]);

  const goLeft = useCallback(() => {
    onDateChange(subDays(selectedDate, 1));
  }, [selectedDate, onDateChange]);

  const goRight = useCallback(() => {
    onDateChange(addDays(selectedDate, 1));
  }, [selectedDate, onDateChange]);

  return (
    <div className="w-full border-b border-white/5 bg-slate-900/80">
      <div className="flex items-center px-1 py-1.5">
        <button
          onClick={goLeft}
          className="flex items-center justify-center w-8 h-10 rounded-md transition-colors shrink-0 text-gray-400 hover:text-white hover:bg-white/10"
          data-testid="date-nav-prev"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className="flex items-center flex-1 justify-center gap-1">
          {days.map((d, i) => (
            <button
              key={i}
              onClick={() => onDateChange(d.date)}
              className={cn(
                "flex flex-col items-center justify-center py-1.5 px-2 sm:px-3 rounded-lg transition-all flex-1",
                d.isSelected && "bg-accent shadow-lg shadow-accent/30",
                d.isToday && !d.isSelected && "text-accent",
                !d.isSelected && !d.isToday && "text-gray-400 hover:text-white hover:bg-white/5"
              )}
              data-testid={`date-day-${i}`}
            >
              <span className={cn(
                "text-[10px] sm:text-[11px] font-semibold uppercase leading-none tracking-wide",
                d.isSelected ? "text-white" : d.isToday ? "text-accent" : "text-gray-500"
              )}>
                {d.isToday ? "Сегодня" : d.dayName}
              </span>
              <span className={cn(
                "text-[11px] sm:text-xs font-bold leading-none mt-0.5",
                d.isSelected ? "text-white" : d.isToday ? "text-white" : "text-gray-300"
              )}>
                {d.dateStr}
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={goRight}
          className="flex items-center justify-center w-8 h-10 rounded-md transition-colors shrink-0 text-gray-400 hover:text-white hover:bg-white/10"
          data-testid="date-nav-next"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

      </div>
    </div>
  );
}
