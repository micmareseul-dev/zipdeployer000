// User Settings types - unified settings storage system
// All user preferences are stored as JSON for easy extensibility

export interface DisplaySettings {
  showOdds: boolean;
  language: 'en' | 'ru';
  timezone: string;
}

export interface NotificationSettings {
  // Match event notifications
  matchStart: boolean;
  goals: boolean;
  finalScore: boolean;
  // Communication channels
  email: boolean;
  push: boolean;
  inApp: boolean;
}

export interface PrivacySettings {
  marketingConsent: boolean;
}

export interface UserSettings {
  display: DisplaySettings;
  notifications: NotificationSettings;
  privacy: PrivacySettings;
}

// Default settings for new users or missing fields
export const DEFAULT_USER_SETTINGS: UserSettings = {
  display: {
    showOdds: true,
    language: 'ru',
    timezone: 'UTC',
  },
  notifications: {
    matchStart: true,
    goals: true,
    finalScore: true,
    email: true,
    push: true,
    inApp: true,
  },
  privacy: {
    marketingConsent: false,
  },
};

// Deep partial type for partial updates
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

// Helper to deep merge settings with defaults
export function mergeWithDefaults(
  stored: DeepPartial<UserSettings> | null | undefined
): UserSettings {
  if (!stored) {
    return { ...DEFAULT_USER_SETTINGS };
  }

  return {
    display: {
      ...DEFAULT_USER_SETTINGS.display,
      ...stored.display,
    },
    notifications: {
      ...DEFAULT_USER_SETTINGS.notifications,
      ...stored.notifications,
    },
    privacy: {
      ...DEFAULT_USER_SETTINGS.privacy,
      ...stored.privacy,
    },
  };
}

// Helper to deep merge partial updates into current settings
export function mergeSettings(
  current: UserSettings,
  updates: DeepPartial<UserSettings>
): UserSettings {
  return {
    display: {
      ...current.display,
      ...updates.display,
    },
    notifications: {
      ...current.notifications,
      ...updates.notifications,
    },
    privacy: {
      ...current.privacy,
      ...updates.privacy,
    },
  };
}
