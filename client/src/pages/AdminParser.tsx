import { useState, useEffect } from "react";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Play, Square, RefreshCw, Database, Activity, AlertCircle, CheckCircle2, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogEntry {
  id: number;
  timestamp: string;
  level: 'info' | 'success' | 'error' | 'warning';
  message: string;
}

interface ParsedMatch {
  id: string;
  sport: 'football' | 'tennis';
  homeTeam: string;
  awayTeam: string;
  score: string;
  status: string;
  lastUpdated: string;
  startTimeFormatted?: string;
  currentMinute?: string;
  period?: string;
  league?: string;
  country?: string;
}

export default function AdminParser() {
  const [isParsing, setIsParsing] = useState(false);
  const [targetUrl, setTargetUrl] = useState("https://fon.bet/sports/football");
  const [selectedSport, setSelectedSport] = useState("football");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [parsedData, setParsedData] = useState<ParsedMatch[]>([]);

  const addLog = (message: string, level: LogEntry['level'] = 'info') => {
    setLogs(prev => [...prev, {
      id: Date.now(),
      timestamp: new Date().toLocaleTimeString(),
      level,
      message
    }].slice(-50));
  };

  // Начальная загрузка данных один раз
  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await fetch('/api/matches');
        const data = await response.json();

        if (data.success) {
          const matches = data.data || [];
          const liveCount = matches.filter((m: any) => m.status === 'live').length;
          const scheduledCount = matches.filter((m: any) => m.status === 'scheduled').length;

          // Полная загрузка всех данных
          const converted = matches.map((m: any) => ({
            id: m.id,
            sport: m.sport || 'football',
            homeTeam: m.homeTeam,
            awayTeam: m.awayTeam,
            score: m.homeScore !== undefined && m.awayScore !== undefined
              ? `${m.homeScore}:${m.awayScore}`
              : '-',
            status: m.status,
            lastUpdated: new Date().toLocaleTimeString(),
            startTimeFormatted: new Date(m.date).toLocaleTimeString(),
            currentMinute: m.liveData?.currentMinute?.toString(),
            period: m.time,
            league: m.league,
            country: m.country
          }));

          setParsedData(converted);

          if (converted.length > 0) {
            addLog('🔄 Парсер работает в фоновом режиме', 'info');
            addLog(`📊 Актуальные данные: ${liveCount} LIVE, ${scheduledCount} предстоящих`, 'success');
          }
        }
      } catch (error: any) {
        console.error('Ошибка получения данных:', error);
      }
    };

    fetchData();
  }, []);

  // Обновление только счетов каждые 4 секунды
  useEffect(() => {
    const updateScores = async () => {
      try {
        const response = await fetch('/api/matches');
        const data = await response.json();

        if (data.success && data.data) {
          const matches = data.data;
          // Обновляем только счет, минуту и период для существующих матчей
          setParsedData(prevData =>
            prevData.map(match => {
              const updatedMatch = matches.find((m: any) => m.id === match.id);
              if (updatedMatch) {
                return {
                  ...match,
                  score: updatedMatch.homeScore !== undefined && updatedMatch.awayScore !== undefined
                    ? `${updatedMatch.homeScore}:${updatedMatch.awayScore}`
                    : '-',
                  currentMinute: updatedMatch.liveData?.currentMinute?.toString(),
                  period: updatedMatch.time,
                  status: updatedMatch.status
                };
              }
              return match;
            })
          );
        }
      } catch (error: any) {
        console.error('Ошибка обновления счетов:', error);
      }
    };

    const interval = setInterval(updateScores, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = async () => {
    setIsParsing(true);
    addLog('🔄 Принудительное обновление данных...', 'info');

    try {
      // Get fresh data from matches endpoint
      const matchesResponse = await fetch('/api/matches');
      const matchesData = await matchesResponse.json();

      // Get system health info
      const healthResponse = await fetch('/api/health');
      const healthData = await healthResponse.json();

      if (matchesData.success) {
        const matches = matchesData.data || [];
        const liveCount = matches.filter((m: any) => m.status === 'live').length;
        const scheduledCount = matches.filter((m: any) => m.status === 'scheduled').length;

        addLog(`✓ Получено ${matches.length} матчей`, 'success');
        addLog(`📊 Из них: ${liveCount} LIVE, ${scheduledCount} предстоящих`, 'info');

        const converted = matches.map((m: any) => ({
          id: m.id,
          sport: m.sport || 'football',
          homeTeam: m.homeTeam,
          awayTeam: m.awayTeam,
          score: m.homeScore !== undefined && m.awayScore !== undefined
            ? `${m.homeScore}:${m.awayScore}`
            : '-',
          status: m.status,
          lastUpdated: new Date().toLocaleTimeString(),
          startTimeFormatted: new Date(m.date).toLocaleTimeString(),
          currentMinute: m.liveData?.currentMinute?.toString(),
          period: m.time,
          league: m.league,
          country: m.country
        }));

        setParsedData(converted);
        addLog('✓ Данные обновлены успешно!', 'success');

        if (healthData.success) {
          const polling = healthData.data?.polling;
          if (polling) {
            addLog(`🔄 Polling status: ${polling.status}`, 'info');
          }
        }
      } else {
        addLog(`✗ Ошибка: ${matchesData.error || 'Unknown error'}`, 'error');
      }
    } catch (error: any) {
      addLog(`✗ Ошибка подключения: ${error.message}`, 'error');
    }
    
    setIsParsing(false);
  };

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-background to-background">
      <Header />
      
      <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-6 gap-6">
        <Sidebar />

        <main className="flex-1 min-w-0 space-y-6">
            <div className="flex items-center justify-between mb-2">
                <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                    <Database className="w-6 h-6 text-primary" />
                    Управление Парсером
                </h1>
                <Badge variant="default" className="text-sm px-3 py-1 bg-green-500 animate-pulse">
                    РАБОТАЕТ 24/7
                </Badge>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Control Panel */}
                <Card className="lg:col-span-2 glass-card border-white/10 bg-black/20">
                    <CardHeader>
                        <CardTitle className="text-white">Настройки Задачи</CardTitle>
                        <CardDescription className="text-gray-400">Настройте источник данных и параметры сбора</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="md:col-span-3 space-y-2">
                                <label className="text-sm font-medium text-gray-300">URL Источника</label>
                                <Input 
                                    value={targetUrl} 
                                    onChange={(e) => setTargetUrl(e.target.value)}
                                    className="bg-white/5 border-white/10 text-white font-mono text-sm" 
                                    placeholder="https://example.com/matches"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-300">Вид спорта</label>
                                <Select value={selectedSport} onValueChange={setSelectedSport}>
                                    <SelectTrigger className="bg-white/5 border-white/10 text-white">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="tennis">Теннис</SelectItem>
                                        <SelectItem value="football">Футбол</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="pt-4 flex gap-3">
                            <Button 
                                onClick={handleRefresh} 
                                disabled={isParsing}
                                className="w-full md:w-auto font-bold bg-blue-500 hover:bg-blue-600"
                            >
                                <RefreshCw className={cn("w-4 h-4 mr-2", isParsing && "animate-spin")} />
                                {isParsing ? "Обновление..." : "Обновить Сейчас"}
                            </Button>
                            <div className="flex items-center gap-2 px-4 py-2 bg-green-500/10 border border-green-500/30 rounded text-green-400 text-sm">
                                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                                Автообновление: ВКЛ
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Status Panel */}
                <Card className="glass-card border-white/10 bg-black/20">
                    <CardHeader>
                        <CardTitle className="text-white flex items-center gap-2">
                            <Activity className="w-5 h-5 text-blue-400" />
                            Статус Системы
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex justify-between items-center py-2 border-b border-white/5">
                            <span className="text-gray-400">Прокси</span>
                            <span className="text-green-400 font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> OK (142ms)</span>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-white/5">
                            <span className="text-gray-400">База Данных</span>
                            <span className="text-green-400 font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Подключено</span>
                        </div>
                        <div className="flex justify-between items-center py-2 border-b border-white/5">
                            <span className="text-gray-400">Матчей в очереди</span>
                            <span className="text-white font-bold">24</span>
                        </div>
                        <div className="flex justify-between items-center py-2">
                            <span className="text-gray-400">Ошибок (24ч)</span>
                            <span className="text-yellow-400 font-bold">3</span>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Live Logs */}
            <Card className="glass-card border-white/10 bg-black/30">
                <CardHeader className="pb-2">
                    <CardTitle className="text-white text-sm uppercase tracking-wider font-bold flex items-center gap-2">
                        <Terminal className="w-4 h-4" />
                        Лог Парсера (Live)
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="h-48 overflow-y-auto font-mono text-xs space-y-1 p-2 bg-black/40 rounded border border-white/5 scrollbar-thin scrollbar-thumb-white/10">
                        {logs.length === 0 ? (
                            <div className="text-gray-600 italic">Ожидание запуска...</div>
                        ) : (
                            logs.map(log => (
                                <div key={log.id} className="flex gap-3">
                                    <span className="text-gray-500 select-none">[{log.timestamp}]</span>
                                    <span className={cn(
                                        log.level === 'info' && "text-blue-300",
                                        log.level === 'success' && "text-green-400",
                                        log.level === 'warning' && "text-yellow-400",
                                        log.level === 'error' && "text-red-400 font-bold"
                                    )}>
                                        {log.level === 'success' && '✓ '}
                                        {log.level === 'error' && '✗ '}
                                        {log.message}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Results Preview */}
            <Card className="glass-card border-white/10 bg-black/20">
                <CardHeader>
                    <CardTitle className="text-white">Полученные Данные (Предпросмотр)</CardTitle>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-white/5 border-white/10">
                                <TableHead className="text-gray-400">Время</TableHead>
                                <TableHead className="text-gray-400">Страна</TableHead>
                                <TableHead className="text-gray-400">Лига</TableHead>
                                <TableHead className="text-gray-400">Матч</TableHead>
                                <TableHead className="text-gray-400">Счет</TableHead>
                                <TableHead className="text-gray-400">Минута / Период</TableHead>
                                <TableHead className="text-gray-400">Статус</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {parsedData.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center text-gray-500 py-8">Нет данных. Запустите парсер.</TableCell>
                                </TableRow>
                            ) : (
                                parsedData.map((match) => (
                                    <TableRow key={match.id} className="hover:bg-white/5 border-white/10">
                                        <TableCell className="font-mono text-blue-300 font-bold text-base">
                                            {match.startTimeFormatted || match.lastUpdated}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="border-purple-500/30 text-purple-300 text-xs font-medium">
                                                {match.country || 'Мир'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-gray-400 text-sm">
                                            {match.league || 'Неизвестная лига'}
                                        </TableCell>
                                        <TableCell className="text-white font-medium">
                                            {match.homeTeam} <span className="text-gray-500">vs</span> {match.awayTeam}
                                        </TableCell>
                                        <TableCell className="text-green-400 font-bold text-lg">{match.score}</TableCell>
                                        <TableCell className="text-yellow-300 font-medium">
                                            {match.status === 'LIVE' ? (
                                                <div className="flex flex-col">
                                                    {match.currentMinute && <span className="text-orange-400 font-bold">{match.currentMinute}'</span>}
                                                    {match.period && <span className="text-xs text-gray-400">{match.period}</span>}
                                                </div>
                                            ) : (
                                                <span className="text-gray-500 text-sm">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {match.status === 'LIVE' ? (
                                                <span className="flex items-center gap-1 text-red-400 text-xs font-bold uppercase animate-pulse">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                                    LIVE
                                                </span>
                                            ) : (
                                                <Badge variant="outline" className="border-blue-500/30 text-blue-300 text-xs">Предст.</Badge>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </main>
      </div>
    </div>
  );
}
