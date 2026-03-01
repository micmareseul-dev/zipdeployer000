import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef } from 'react';
import { setCookie, getCookie, hasCookieConsent } from '@/lib/cookies';
import { useAuth } from '@/context/AuthContext';
import { apiClient, patchJson, fetchJson } from '@/lib/api';
import type {
  UserSettings,
  DeepPartial,
  DisplaySettings,
  NotificationSettings,
  PrivacySettings,
} from '@shared/types/settings';
import { DEFAULT_USER_SETTINGS, mergeSettings } from '@shared/types/settings';

interface SettingsContextType {
  settings: UserSettings;
  isLoading: boolean;
  isSaving: boolean;
  // Display settings
  updateDisplaySettings: (updates: Partial<DisplaySettings>) => Promise<void>;
  // Notification settings
  updateNotificationSettings: (updates: Partial<NotificationSettings>) => Promise<void>;
  // Privacy settings
  updatePrivacySettings: (updates: Partial<PrivacySettings>) => Promise<void>;
  // Convenience methods
  toggleShowOdds: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const STORAGE_KEY = 'wg_user_settings';

/**
 * Get stored settings from cookie/localStorage
 */
function getStoredSettings(): UserSettings {
  // Try cookie first if consent is given
  if (hasCookieConsent()) {
    const cookieValue = getCookie<DeepPartial<UserSettings>>(STORAGE_KEY);
    if (cookieValue) {
      return mergeSettings(DEFAULT_USER_SETTINGS, cookieValue);
    }
  }

  // Fallback to localStorage
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as DeepPartial<UserSettings>;
      return mergeSettings(DEFAULT_USER_SETTINGS, parsed);
    }
  } catch {
    // Ignore parse errors
  }

  // Migrate old showOdds setting if it exists
  try {
    const oldShowOdds = localStorage.getItem('wg_show_odds');
    if (oldShowOdds !== null) {
      const settings = { ...DEFAULT_USER_SETTINGS };
      settings.display.showOdds = JSON.parse(oldShowOdds);
      return settings;
    }
  } catch {
    // Ignore
  }

  return { ...DEFAULT_USER_SETTINGS };
}

/**
 * Save settings to cookie/localStorage
 */
function saveStoredSettings(settings: UserSettings): void {
  if (hasCookieConsent()) {
    setCookie(STORAGE_KEY, settings);
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(getStoredSettings);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const hasFetched = useRef(false);

  // Fetch settings from server when authenticated
  useEffect(() => {
    if (isAuthenticated && !authLoading && !hasFetched.current) {
      hasFetched.current = true;
      setIsLoading(true);

      fetchJson<ApiResponse<UserSettings>>('/api/user/settings')
        .then((response) => {
          if (response.success && response.data) {
            setSettings(response.data);
            saveStoredSettings(response.data);
          }
        })
        .catch((error) => {
          console.error('Failed to fetch settings:', error);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }

    // Reset fetch flag when logged out
    if (!isAuthenticated && !authLoading) {
      hasFetched.current = false;
    }
  }, [isAuthenticated, authLoading]);

  // Save settings to local storage whenever they change
  useEffect(() => {
    saveStoredSettings(settings);
  }, [settings]);

  /**
   * Update settings on server if authenticated
   */
  const syncToServer = useCallback(async (updates: DeepPartial<UserSettings>): Promise<void> => {
    if (!isAuthenticated) return;

    setIsSaving(true);
    try {
      const response = await patchJson<ApiResponse<UserSettings>>('/api/user/settings', updates);
      if (response.success && response.data) {
        setSettings(response.data);
      }
    } catch (error) {
      console.error('Failed to save settings:', error);
      throw error;
    } finally {
      setIsSaving(false);
    }
  }, [isAuthenticated]);

  /**
   * Update display settings
   */
  const updateDisplaySettings = useCallback(async (updates: Partial<DisplaySettings>): Promise<void> => {
    // Optimistically update local state
    setSettings(prev => ({
      ...prev,
      display: { ...prev.display, ...updates },
    }));

    // Sync to server if authenticated
    try {
      await syncToServer({ display: updates });
    } catch {
      // Revert on error would be complex; for now just log
    }
  }, [syncToServer]);

  /**
   * Update notification settings
   */
  const updateNotificationSettings = useCallback(async (updates: Partial<NotificationSettings>): Promise<void> => {
    setSettings(prev => ({
      ...prev,
      notifications: { ...prev.notifications, ...updates },
    }));

    try {
      await syncToServer({ notifications: updates });
    } catch {
      // Log error
    }
  }, [syncToServer]);

  /**
   * Update privacy settings
   */
  const updatePrivacySettings = useCallback(async (updates: Partial<PrivacySettings>): Promise<void> => {
    setSettings(prev => ({
      ...prev,
      privacy: { ...prev.privacy, ...updates },
    }));

    try {
      await syncToServer({ privacy: updates });
    } catch {
      // Log error
    }
  }, [syncToServer]);

  /**
   * Toggle show odds (convenience method)
   */
  const toggleShowOdds = useCallback(async (): Promise<void> => {
    const newValue = !settings.display.showOdds;
    await updateDisplaySettings({ showOdds: newValue });
  }, [settings.display.showOdds, updateDisplaySettings]);

  return (
    <SettingsContext.Provider value={{
      settings,
      isLoading,
      isSaving,
      updateDisplaySettings,
      updateNotificationSettings,
      updatePrivacySettings,
      toggleShowOdds,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}
