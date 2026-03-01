import { useState, useEffect, useCallback, useRef, createContext, useContext, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "wg_goal_sound";

let goalAudio: HTMLAudioElement | null = null;

export function playGoalSound() {
  try {
    if (!goalAudio) {
      goalAudio = new Audio('/sounds/kick.mp3');
      goalAudio.volume = 0.8;
    }
    goalAudio.currentTime = 0;
    goalAudio.play().catch(() => {});
  } catch {}
}

export function useGoalSoundDetection(liveMatches: Array<{ id: string; homeScore?: number | null; awayScore?: number | null }>) {
  const { isMuted, addGoalHighlight } = useGoalSound();
  const previousScoresRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (liveMatches.length > 0) {
      liveMatches.forEach((match) => {
        const currentTotal = (match.homeScore || 0) + (match.awayScore || 0);
        const prevTotal = previousScoresRef.current.get(match.id);
        if (prevTotal !== undefined && currentTotal > prevTotal) {
          if (!isMuted) {
            playGoalSound();
          }
          addGoalHighlight(match.id);
        }
      });
    }
    const newScores = new Map<string, number>();
    liveMatches.forEach((match) => {
      newScores.set(match.id, (match.homeScore || 0) + (match.awayScore || 0));
    });
    previousScoresRef.current = newScores;
  }, [liveMatches, isMuted, addGoalHighlight]);
}

interface GoalSoundContextType {
  isMuted: boolean;
  toggle: () => void;
  goalMatchIds: Set<string>;
  addGoalHighlight: (matchId: string) => void;
}

const GoalSoundContext = createContext<GoalSoundContextType>({
  isMuted: true,
  toggle: () => {},
  goalMatchIds: new Set(),
  addGoalHighlight: () => {},
});

export function GoalSoundProvider({ children }: { children: ReactNode }) {
  const [isMuted, setIsMuted] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored !== null ? stored === "true" : true;
    } catch {
      return true;
    }
  });

  const [goalMatchIds, setGoalMatchIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(isMuted));
    } catch {}
  }, [isMuted]);

  const toggle = useCallback(() => setIsMuted(prev => !prev), []);

  const addGoalHighlight = useCallback((matchId: string) => {
    setGoalMatchIds(prev => {
      const next = new Set(prev);
      next.add(matchId);
      return next;
    });
    setTimeout(() => {
      setGoalMatchIds(prev => {
        const next = new Set(prev);
        next.delete(matchId);
        return next;
      });
    }, 6000);
  }, []);

  return (
    <GoalSoundContext.Provider value={{ isMuted, toggle, goalMatchIds, addGoalHighlight }}>
      {children}
    </GoalSoundContext.Provider>
  );
}

export function useGoalSound() {
  return useContext(GoalSoundContext);
}

interface GoalSoundToggleProps {
  className?: string;
}

export function GoalSoundToggle({ className }: GoalSoundToggleProps) {
  const { isMuted, toggle } = useGoalSound();

  return (
    <div className={cn("flex items-center ml-auto", className)}>
      <Button
        variant={isMuted ? "ghost" : "default"}
        size="icon"
        onClick={toggle}
        data-testid="button-goal-sound-toggle"
        className={cn(
          !isMuted && "bg-accent/20 text-accent border-accent/30"
        )}
      >
        {isMuted ? (
          <VolumeX className="h-4 w-4" />
        ) : (
          <Volume2 className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}
