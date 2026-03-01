import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { apiClient } from '@/lib/api';

// User type (subset of full User type)
export interface AuthUser {
  id: string;
  email: string;
  username: string;
  createdAt: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth state on mount
  useEffect(() => {
    const initAuth = async () => {
      const refreshToken = apiClient.getRefreshToken();

      if (refreshToken) {
        try {
          // Try to refresh the access token
          const response = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
          });

          if (response.ok) {
            const data = await response.json();

            if (data.success && data.data) {
              apiClient.setAccessToken(data.data.accessToken);
              apiClient.setRefreshToken(data.data.refreshToken);

              // Fetch current user
              const userResponse = await apiClient.fetch('/api/auth/me');
              if (userResponse.ok) {
                const userData = await userResponse.json();
                if (userData.success && userData.data) {
                  setUser(userData.data);
                }
              }
            }
          } else {
            // Refresh failed, clear tokens
            apiClient.clearTokens();
          }
        } catch {
          // Silent fail, user will need to log in
          apiClient.clearTokens();
        }
      }

      setIsLoading(false);
    };

    // Set up auth change callback
    apiClient.setOnAuthChange((isAuthenticated) => {
      if (!isAuthenticated) {
        setUser(null);
      }
    });

    initAuth();

    // Cleanup
    return () => {
      apiClient.setOnAuthChange(null);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Login failed');
    }

    if (data.success && data.data) {
      apiClient.setAccessToken(data.data.accessToken);
      apiClient.setRefreshToken(data.data.refreshToken);
      setUser(data.data.user);

      // Dispatch event for legacy components
      window.dispatchEvent(new Event('userLoggedIn'));
    } else {
      throw new Error('Login failed');
    }
  }, []);

  const register = useCallback(async (email: string, username: string, password: string) => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, username, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Registration failed');
    }

    if (data.success && data.data) {
      apiClient.setAccessToken(data.data.accessToken);
      apiClient.setRefreshToken(data.data.refreshToken);
      setUser(data.data.user);

      // Dispatch event for legacy components
      window.dispatchEvent(new Event('userLoggedIn'));
    } else {
      throw new Error('Registration failed');
    }
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = apiClient.getRefreshToken();

    try {
      await apiClient.fetch('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Ignore logout errors, clear local state anyway
    }

    apiClient.clearTokens();
    setUser(null);

    // Remove legacy localStorage flag
    localStorage.removeItem('isLoggedIn');
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const response = await apiClient.fetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Password change failed');
    }

    // Password changed, user needs to log in again
    apiClient.clearTokens();
    setUser(null);
  }, []);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    register,
    logout,
    changePassword,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
