/**
 * API client with authentication support
 * - Adds Authorization header with access token
 * - Handles 401 responses by attempting token refresh
 * - Retries original request after successful refresh
 */

const REFRESH_TOKEN_KEY = 'wg_refresh_token';

class ApiClient {
  private accessToken: string | null = null;
  private refreshPromise: Promise<boolean> | null = null;
  private onAuthChange: ((isAuthenticated: boolean) => void) | null = null;

  /**
   * Set the access token
   */
  setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  /**
   * Get the current access token
   */
  getAccessToken(): string | null {
    return this.accessToken;
  }

  /**
   * Set the refresh token in localStorage
   */
  setRefreshToken(token: string | null): void {
    if (token) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    }
  }

  /**
   * Get the refresh token from localStorage
   */
  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  }

  /**
   * Set callback for auth state changes
   */
  setOnAuthChange(callback: ((isAuthenticated: boolean) => void) | null): void {
    this.onAuthChange = callback;
  }

  /**
   * Clear all tokens
   */
  clearTokens(): void {
    this.accessToken = null;
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }

  /**
   * Make an authenticated fetch request
   */
  async fetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers);

    // Add Authorization header if we have an access token
    if (this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }

    // Add Content-Type for JSON requests
    if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(url, { ...options, headers });

    // Handle 401 Unauthorized
    if (response.status === 401 && this.getRefreshToken()) {
      const refreshed = await this.attemptRefresh();

      if (refreshed) {
        // Retry the original request with new token
        headers.set('Authorization', `Bearer ${this.accessToken}`);
        return fetch(url, { ...options, headers });
      } else {
        // Refresh failed, clear tokens and notify
        this.clearTokens();
        this.onAuthChange?.(false);
      }
    }

    return response;
  }

  /**
   * Attempt to refresh the access token
   */
  private async attemptRefresh(): Promise<boolean> {
    // Deduplicate concurrent refresh attempts
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.doRefresh();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  /**
   * Perform the actual token refresh
   */
  private async doRefresh(): Promise<boolean> {
    const refreshToken = this.getRefreshToken();

    if (!refreshToken) {
      return false;
    }

    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json();

      if (data.success && data.data) {
        this.accessToken = data.data.accessToken;
        this.setRefreshToken(data.data.refreshToken);
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }
}

// Export singleton instance
export const apiClient = new ApiClient();

// Helper functions for common operations
export async function fetchJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await apiClient.fetch(url, options);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

export async function postJson<T>(url: string, data: unknown): Promise<T> {
  return fetchJson<T>(url, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function putJson<T>(url: string, data: unknown): Promise<T> {
  return fetchJson<T>(url, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function patchJson<T>(url: string, data: unknown): Promise<T> {
  return fetchJson<T>(url, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteRequest<T>(url: string): Promise<T> {
  return fetchJson<T>(url, { method: 'DELETE' });
}
