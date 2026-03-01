import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import http from 'http';
import https from 'https';
import { externalApiConfig, bookiesApiConfig } from '../config/index.js';
import { ExternalApiError } from '../utils/errors.js';
import logger from '../utils/logger.js';

/**
 * Configures an axios instance with Bookies API auth interceptors and error logging.
 */
function configureInterceptors(client: AxiosInstance): void {
  // Request interceptor — add credentials
  client.interceptors.request.use(
    (config) => {
      if (bookiesApiConfig.username && bookiesApiConfig.token) {
        const separator = config.url?.includes('?') ? '&' : '?';
        config.url = `${config.url}${separator}login=${bookiesApiConfig.username}&token=${bookiesApiConfig.token}`;
      }
      logger.debug(`API Request: ${config.method?.toUpperCase()} ${config.url}`);
      return config;
    },
    (error) => {
      logger.error('API Request Error:', error);
      return Promise.reject(error);
    }
  );

  // Response interceptor
  client.interceptors.response.use(
    (response) => {
      logger.debug(`API Response: ${response.status} ${response.config.url}`);
      return response;
    },
    (error) => {
      const axErr = error as AxiosError;
      if (axErr.response) {
        logger.error(
          `API Error Response: ${axErr.response.status} ${axErr.response.config.url}`,
          { data: axErr.response.data, headers: axErr.response.headers }
        );
      } else if (axErr.request) {
        logger.error('API Error: No response received', { url: axErr.config?.url });
      } else {
        logger.error('API Error:', axErr.message);
      }
      return Promise.reject(error);
    }
  );
}

export class ApiClientService {
  // Separate HTTP agents so polling and user requests don't share connection pools
  private pollingClient: AxiosInstance;
  private userClient: AxiosInstance;
  private retryAttempts: number;
  private retryDelay: number;

  // In-flight request deduplication for user-facing requests
  private pendingRequests = new Map<string, Promise<any>>();

  constructor() {
    this.retryAttempts = externalApiConfig.retryAttempts;
    this.retryDelay = externalApiConfig.retryDelay;

    // Polling client: dedicated connection pool, standard timeout
    this.pollingClient = axios.create({
      baseURL: externalApiConfig.baseUrl,
      timeout: externalApiConfig.timeout,
      headers: { 'Content-Type': 'application/json' },
      httpAgent: new http.Agent({ keepAlive: true, maxSockets: 6 }),
      httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 6 }),
    });

    // User-facing client: dedicated connection pool, longer timeout for detail requests
    this.userClient = axios.create({
      baseURL: externalApiConfig.baseUrl,
      timeout: 12000, // 12s — generous for user-facing detail requests
      headers: { 'Content-Type': 'application/json' },
      httpAgent: new http.Agent({ keepAlive: true, maxSockets: 10 }),
      httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 10 }),
    });

    configureInterceptors(this.pollingClient);
    configureInterceptors(this.userClient);
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async retryRequest<T>(
    requestFn: () => Promise<T>,
    attempt: number = 1,
    maxAttempts?: number
  ): Promise<T> {
    const max = maxAttempts ?? this.retryAttempts;
    try {
      return await requestFn();
    } catch (error) {
      if (attempt >= max) {
        throw error;
      }

      const isRetryable = this.isRetryableError(error as AxiosError);
      if (!isRetryable) {
        throw error;
      }

      logger.warn(`Retrying request (attempt ${attempt + 1}/${max})`);
      await this.delay(this.retryDelay * attempt);

      return this.retryRequest(requestFn, attempt + 1, max);
    }
  }

  private isRetryableError(error: AxiosError): boolean {
    if (!error.response) {
      return true; // Network errors are retryable
    }

    const status = error.response.status;
    return status >= 500 || status === 429; // Server errors and rate limits
  }

  /**
   * GET with retries — used by polling (background) requests.
   * Uses the polling-dedicated connection pool.
   */
  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.retryRequest(() =>
        this.pollingClient.get<T>(url, config)
      );
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new ExternalApiError(
        `Failed to fetch from ${url}: ${axiosError.message}`
      );
    }
  }

  /**
   * GET for user-facing detail requests — 1 retry, 12s timeout, dedicated connection pool.
   * Also deduplicates concurrent requests for the same URL.
   */
  async getOnce<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    // Dedup key: strip credentials (they're added by interceptor)
    const dedupKey = url + (config?.timeout ? `:t${config.timeout}` : '');

    const existing = this.pendingRequests.get(dedupKey);
    if (existing) {
      logger.debug(`Deduplicating in-flight request: ${url}`);
      return existing as Promise<T>;
    }

    const request = this._doGetOnce<T>(url, config);
    this.pendingRequests.set(dedupKey, request);

    try {
      return await request;
    } finally {
      this.pendingRequests.delete(dedupKey);
    }
  }

  private async _doGetOnce<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      // 1 retry (2 total attempts), uses user-dedicated connection pool
      const response = await this.retryRequest(
        () => this.userClient.get<T>(url, config),
        1,
        2 // max 2 attempts
      );
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new ExternalApiError(
        `Failed to fetch from ${url}: ${axiosError.message}`
      );
    }
  }

  async post<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.retryRequest(() =>
        this.userClient.post<T>(url, data, config)
      );
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new ExternalApiError(
        `Failed to post to ${url}: ${axiosError.message}`
      );
    }
  }

  async put<T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.retryRequest(() =>
        this.userClient.put<T>(url, data, config)
      );
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new ExternalApiError(
        `Failed to put to ${url}: ${axiosError.message}`
      );
    }
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.retryRequest(() =>
        this.userClient.delete<T>(url, config)
      );
      return response.data;
    } catch (error) {
      const axiosError = error as AxiosError;
      throw new ExternalApiError(
        `Failed to delete from ${url}: ${axiosError.message}`
      );
    }
  }

  // Health check method
  async healthCheck(): Promise<boolean> {
    try {
      await this.get('/health');
      return true;
    } catch (error) {
      logger.error('API health check failed:', error);
      return false;
    }
  }
}

// Singleton instance
let apiClient: ApiClientService;

export function getApiClient(): ApiClientService {
  if (!apiClient) {
    apiClient = new ApiClientService();
  }
  return apiClient;
}

export default getApiClient;
