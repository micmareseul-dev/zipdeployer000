import { useState, useEffect } from "react";
import { Star, Heart, Smartphone, X, Mail, ChevronLeft, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export function WelcomeModal() {
  const { login, register } = useAuth();
  const [isVisible, setIsVisible] = useState(false);
  const [view, setView] = useState<'main' | 'login' | 'register' | 'success'>('main');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const resetForm = () => {
    setEmail('');
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setError('');
    setIsLoading(false);
  };

  const handleLogin = async () => {
    if (!email || !password) {
      setError('Заполните все поля');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      await login(email, password);
      setView('success');
      setTimeout(() => {
        setIsVisible(false);
        setView('main');
        resetForm();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка входа');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!email || !username || !password || !confirmPassword) {
      setError('Заполните все поля');
      return;
    }

    if (password !== confirmPassword) {
      setError('Пароли не совпадают');
      return;
    }

    if (password.length < 8) {
      setError('Пароль должен быть не менее 8 символов');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      await register(email, username, password);
      setView('success');
      setTimeout(() => {
        setIsVisible(false);
        setView('main');
        resetForm();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка регистрации');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const handleShowWelcome = () => {
      setIsVisible(true);
      setView('main');
    };
    
    window.addEventListener('showWelcomeModal', handleShowWelcome);
    return () => window.removeEventListener('showWelcomeModal', handleShowWelcome);
  }, []);

  const handleClose = () => {
    setIsVisible(false);
    setView('main');
    resetForm();
  };

  if (!isVisible) return null;

  if (view === 'success') {
    return (
      <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="relative bg-secondary rounded-2xl shadow-2xl border border-white/10 max-w-sm w-full mx-4 overflow-hidden">
          <button onClick={handleClose} className="absolute top-4 right-4 text-gray-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>

          <div className="p-8 flex flex-col items-center justify-center">
            <h2 className="text-white font-bold text-xl text-center mb-8">
              Вы успешно вошли в систему.
            </h2>

            <div className="relative w-16 h-16 mb-4">
              <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full animate-spin" style={{ animationDuration: '2s' }}>
                <circle cx="50" cy="50" r="45" stroke="#374151" strokeWidth="6" fill="none" />
                <path d="M50 5 A45 45 0 0 1 95 50" stroke="#0ea5e9" strokeWidth="6" fill="none" strokeLinecap="round" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-6 h-6">
                  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                    <circle cx="50" cy="50" r="12" fill="#0ea5e9" />
                  </svg>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-2">
              <span className="font-black text-xl tracking-tight text-white">
                my<span className="text-accent">gol</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'login') {
    return (
      <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="relative bg-secondary rounded-2xl shadow-2xl border border-white/10 max-w-sm w-full mx-4 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            <button
              onClick={() => { setView('main'); setError(''); }}
              className="flex items-center gap-1 text-gray-400 hover:text-white text-sm"
            >
              <ChevronLeft className="w-4 h-4" />
              Назад
            </button>
            <button onClick={handleClose} className="text-gray-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6">
            <h2 className="text-white font-bold text-xl text-center mb-6">
              Войти в существующую<br/>учетную запись
            </h2>

            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm text-center">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Электронная почта"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Пароль"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
            </div>

            <button
              onClick={handleLogin}
              disabled={isLoading}
              className="w-full mt-6 bg-primary hover:bg-primary/90 text-white font-medium py-3 px-4 rounded-lg transition-colors uppercase tracking-wider text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Авторизоваться
            </button>

            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-px bg-white/10"></div>
              <span className="text-gray-400 text-sm">или</span>
              <div className="flex-1 h-px bg-white/10"></div>
            </div>

            <div className="text-center">
              <span className="text-muted-foreground text-sm">Нет аккаунта? </span>
              <button
                onClick={() => { setView('register'); setError(''); }}
                className="text-primary hover:underline text-sm font-medium"
              >
                Зарегистрируйтесь
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'register') {
    return (
      <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="relative bg-secondary rounded-2xl shadow-2xl border border-white/10 max-w-sm w-full mx-4 overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-white/10">
            <button
              onClick={() => { setView('main'); setError(''); }}
              className="flex items-center gap-1 text-gray-400 hover:text-white text-sm"
            >
              <ChevronLeft className="w-4 h-4" />
              Назад
            </button>
            <button onClick={handleClose} className="text-gray-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6">
            <h2 className="text-white font-bold text-xl text-center mb-6">
              Создать аккаунт
            </h2>

            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm text-center">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Электронная почта"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Имя пользователя"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Пароль (минимум 8 символов)"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Подтвердите пароль"
                disabled={isLoading}
                className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
              />
            </div>

            <button
              onClick={handleRegister}
              disabled={isLoading}
              className="w-full mt-6 bg-primary hover:bg-primary/90 text-white font-medium py-3 px-4 rounded-lg transition-colors uppercase tracking-wider text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              Зарегистрироваться
            </button>

            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-px bg-white/10"></div>
              <span className="text-gray-400 text-sm">или</span>
              <div className="flex-1 h-px bg-white/10"></div>
            </div>

            <div className="text-center">
              <span className="text-muted-foreground text-sm">Уже есть аккаунт? </span>
              <button
                onClick={() => { setView('login'); setError(''); }}
                className="text-primary hover:underline text-sm font-medium"
              >
                Войти
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="relative bg-background rounded-2xl shadow-2xl max-w-3xl w-full mx-4 overflow-hidden flex">
        <button
          onClick={handleClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="hidden md:flex flex-col items-center justify-center bg-gradient-to-b from-primary/20 to-background p-8 w-[280px]">
          <h3 className="text-white font-bold text-lg text-center mb-6">
            Скачай приложение для iOS или Android
          </h3>
          
          <div className="relative">
            <div className="w-[180px] h-[360px] bg-black rounded-[30px] border-4 border-gray-700 flex flex-col items-center justify-center p-4 relative overflow-hidden">
              <div className="absolute top-2 left-1/2 -translate-x-1/2 w-16 h-4 bg-gray-800 rounded-full"></div>
              
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 relative">
                  <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                    <circle cx="50" cy="50" r="45" stroke="#0ea5e9" strokeWidth="6" fill="none" />
                    <path d="M50 10 L50 90 M10 50 L90 50" stroke="#0ea5e9" strokeWidth="3" opacity="0.5" />
                    <circle cx="50" cy="50" r="12" fill="#0ea5e9" />
                  </svg>
                </div>
                <span className="font-black text-xl tracking-tight text-white">
                  my<span className="text-accent">gol</span>
                </span>
              </div>
              
              <div className="bg-white p-3 rounded-lg">
                <div className="w-24 h-24 bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iI2ZmZiIvPjxwYXRoIGQ9Ik0xMCAxMGg4djhoLTh6TTIwIDEwaDh2OGgtOHpNMzAgMTBoOHY4aC04ek00MCAxMGg4djhoLTh6TTUwIDEwaDh2OGgtOHpNNjAgMTBoOHY4aC04ek03MCAxMGg4djhoLTh6TTgwIDEwaDh2OGgtOHpNMTAgMjBoOHY4aC04ek0zMCAyMGg4djhoLTh6TTUwIDIwaDh2OGgtOHpNNzAgMjBoOHY4aC04ek0xMCAzMGg4djhoLTh6TTMwIDMwaDh2OGgtOHpNNTAgMzBoOHY4aC04ek03MCAzMGg4djhoLTh6TTEwIDQwaDh2OGgtOHpNMzAgNDBoOHY4aC04ek01MCA0MGg4djhoLTh6TTcwIDQwaDh2OGgtOHpNMTAgNTBoOHY4aC04ek0zMCA1MGg4djhoLTh6TTUwIDUwaDh2OGgtOHpNNzAgNTBoOHY4aC04ek0xMCA2MGg4djhoLTh6TTMwIDYwaDh2OGgtOHpNNTAgNjBoOHY4aC04ek03MCA2MGg4djhoLTh6TTEwIDcwaDh2OGgtOHpNMzAgNzBoOHY4aC04ek01MCA3MGg4djhoLTh6TTcwIDcwaDh2OGgtOHpNMTAgODBoOHY4aC04ek0yMCA4MGg4djhoLTh6TTMwIDgwaDh2OGgtOHpNNDAgODBoOHY4aC04ek01MCA4MGg4djhoLTh6TTYwIDgwaDh2OGgtOHpNNzAgODBoOHY4aC04ek04MCA4MGg4djhoLTh6IiBmaWxsPSIjMDAwIi8+PC9zdmc+')] bg-contain"></div>
              </div>
              
              <p className="text-gray-400 text-xs mt-3 text-center">
                Сканируй для загрузки
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 p-8">
          <h2 className="text-white font-bold text-2xl text-center mb-2">
            Получи полный доступ
          </h2>
          <p className="text-gray-400 text-sm text-center mb-6">
            Быстро, бесплатно и с бонусами. Регистрация за секунды!
          </p>

          <div className="flex justify-center gap-8 mb-8">
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <Star className="w-5 h-5 text-primary" />
              </div>
              <p className="text-gray-300 text-xs text-center">
                Сохраняй<br/>любимые команды
              </p>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <Heart className="w-5 h-5 text-primary" />
              </div>
              <p className="text-gray-300 text-xs text-center">
                Сохраняй<br/>любимые матчи
              </p>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-primary" />
              </div>
              <p className="text-gray-300 text-xs text-center">
                Избранное на<br/>всех устройствах
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => setView('login')}
              className="w-full flex items-center justify-center gap-3 bg-primary hover:bg-primary/90 text-white font-medium py-3 px-4 rounded-lg transition-colors"
            >
              <Mail className="w-5 h-5" />
              Войти
            </button>

            <button
              onClick={() => setView('register')}
              className="w-full flex items-center justify-center gap-3 bg-secondary hover:bg-secondary/80 text-white font-medium py-3 px-4 rounded-lg transition-colors border border-white/10"
            >
              Создать аккаунт
            </button>
          </div>

          <p className="text-gray-500 text-[10px] text-center mt-4 leading-relaxed">
            Нажимая кнопку, вы соглашаетесь с{' '}
            <a href="#" className="text-gray-400 underline hover:text-white">Условиями использования</a>
            {' '}и{' '}
            <a href="#" className="text-gray-400 underline hover:text-white">Политикой конфиденциальности</a>
          </p>
        </div>
      </div>
    </div>
  );
}
