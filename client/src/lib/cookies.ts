// Cookie utility functions for favorites persistence

const COOKIE_EXPIRY_DAYS = 365;

export interface CookieOptions {
  expires?: number; // days
  path?: string;
  secure?: boolean;
  sameSite?: 'strict' | 'lax' | 'none';
}

/**
 * Set a cookie with JSON value
 */
export function setCookie<T>(name: string, value: T, options: CookieOptions = {}): void {
  const {
    expires = COOKIE_EXPIRY_DAYS,
    path = '/',
    secure = window.location.protocol === 'https:',
    sameSite = 'lax'
  } = options;

  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + expires);

  const cookieValue = encodeURIComponent(JSON.stringify(value));

  let cookieString = `${name}=${cookieValue}; expires=${expiryDate.toUTCString()}; path=${path}; SameSite=${sameSite}`;

  if (secure) {
    cookieString += '; Secure';
  }

  document.cookie = cookieString;
}

/**
 * Get a cookie and parse as JSON
 */
export function getCookie<T>(name: string): T | null {
  const cookies = document.cookie.split(';');

  for (const cookie of cookies) {
    const [cookieName, cookieValue] = cookie.trim().split('=');

    if (cookieName === name && cookieValue) {
      try {
        return JSON.parse(decodeURIComponent(cookieValue)) as T;
      } catch {
        return null;
      }
    }
  }

  return null;
}

/**
 * Delete a cookie
 */
export function deleteCookie(name: string, path: string = '/'): void {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=${path}`;
}

/**
 * Check if cookie consent has been given
 */
export function hasCookieConsent(): boolean {
  return getCookie<boolean>('cookie_consent') === true;
}

/**
 * Set cookie consent
 */
export function setCookieConsent(accepted: boolean): void {
  setCookie('cookie_consent', accepted, { expires: 365 });
}

/**
 * Get the size of a cookie value in bytes (approximate)
 */
export function getCookieSize(name: string): number {
  const value = getCookie<unknown>(name);
  if (!value) return 0;
  return new Blob([JSON.stringify(value)]).size;
}
