import { Loader2 } from "lucide-react";

export function MatchesLoading() {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-3">
      <Loader2 className="h-8 w-8 text-accent animate-spin" />
      <span className="text-sm text-muted-foreground">Загрузка матчей...</span>
    </div>
  );
}
