import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface UserData {
  id: number;
  name: string;
  email: string;
  role: string;
  createdAt?: string;
}

interface WrappedApiResponse<T> {
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

export interface CachedUserEntry {
  data: UserData;
  cachedAt: number;
}

export interface UserLookupResult {
  user: UserData | null;
  source: 'live' | 'cache-fallback' | 'not-found';
  cachedAt?: string;
}

export interface FindUserOptions {
  useCacheFallback?: boolean;
  maxRetries?: number;
}

export interface UpstreamHealthStatus {
  status: 'up' | 'down';
  url: string;
  latencyMs: number;
  message?: string;
}

@Injectable()
export class UserClientService {
  private readonly logger = new Logger(UserClientService.name);
  private readonly userServiceUrl =
    process.env.USER_SERVICE_URL ?? 'http://localhost:3001';
  private readonly defaultMaxRetries = 3;
  private readonly retryBaseDelayMs = Number(
    process.env.HTTP_RETRY_DELAY_MS ?? 300,
  );
  private readonly cacheTtlMs = 5 * 60 * 1000; // 5 menit
  private readonly userCache = new Map<number, CachedUserEntry>();

  constructor(private readonly httpService: HttpService) {}

  private extractUserData(
    payload: UserData | WrappedApiResponse<UserData>,
  ): UserData {
    if (
      payload &&
      typeof payload === 'object' &&
      'data' in payload &&
      payload.data &&
      typeof payload.data === 'object'
    ) {
      return payload.data;
    }
    return payload as UserData;
  }

  private getCachedUser(userId: number): CachedUserEntry | null {
    const entry = this.userCache.get(userId);
    if (!entry) {
      return null;
    }
    if (Date.now() - entry.cachedAt > this.cacheTtlMs) {
      this.userCache.delete(userId);
      return null;
    }
    return entry;
  }

  private isConnectionRefused(error: AxiosError): boolean {
    if (
      error.code === 'ECONNREFUSED' ||
      error.code === 'ECONNRESET' ||
      error.code === 'ENOTFOUND'
    ) {
      return true;
    }
    // Node.js AggregateError ketika localhost resolve ke IPv4 & IPv6
    const cause = error.cause as { code?: string } | undefined;
    if (cause?.code === 'ECONNREFUSED') {
      return true;
    }
    return false;
  }

  private isTimeoutError(error: AxiosError): boolean {
    return (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      error.code === 'ERR_CANCELED'
    );
  }

  private isRetryable(error: AxiosError): boolean {
    if (error.response?.status && error.response.status >= 400 && error.response.status < 500) {
      return false;
    }
    if (this.isConnectionRefused(error) || this.isTimeoutError(error)) {
      return true;
    }
    if (error.response?.status && error.response.status >= 500) {
      return true;
    }
    return false;
  }

  private async delay(ms: number): Promise<void> {
    if (ms <= 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  async findUserWithMeta(
    userId: number,
    options: FindUserOptions = {},
  ): Promise<UserLookupResult> {
    const useCacheFallback = options.useCacheFallback ?? false;
    const maxRetries = options.maxRetries ?? this.defaultMaxRetries;
    const endpoint = `/users/${userId}`;
    const fullUrl = `${this.userServiceUrl}${endpoint}`;
    let lastError: AxiosError | undefined;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const startTime = Date.now();
      try {
        this.logger.log(
          `[REQ] GET ${fullUrl} (percobaan ${attempt}/${maxRetries})`,
        );

        const response = await firstValueFrom(
          this.httpService.get<UserData | WrappedApiResponse<UserData>>(
            endpoint,
          ),
        );

        const duration = Date.now() - startTime;
        const userData = this.extractUserData(response.data);

        this.userCache.set(userId, {
          data: userData,
          cachedAt: Date.now(),
        });

        this.logger.log(
          `[RES] GET ${fullUrl} -> ${response.status} (${duration}ms) | user: ${userData.name}`,
        );

        return { user: userData, source: 'live' };
      } catch (error) {
        const duration = Date.now() - startTime;
        const axiosError = error as AxiosError;
        lastError = axiosError;

        if (axiosError.response?.status === 404) {
          this.userCache.delete(userId);
          this.logger.warn(
            `[RES] GET ${fullUrl} -> 404 (${duration}ms) | User dengan ID ${userId} tidak ditemukan`,
          );
          return { user: null, source: 'not-found' };
        }

        const shouldRetry = attempt < maxRetries && this.isRetryable(axiosError);
        if (shouldRetry) {
          const waitMs = this.retryBaseDelayMs * attempt;
          this.logger.warn(
            `[RETRY] GET ${fullUrl} gagal (${axiosError.code ?? axiosError.response?.status ?? axiosError.message}, ${duration}ms). Mencoba ulang dalam ${waitMs}ms...`,
          );
          await this.delay(waitMs);
          continue;
        }

        this.logger.error(
          `[ERR] GET ${fullUrl} gagal setelah ${attempt} percobaan (${duration}ms): ${axiosError.code ?? ''} ${axiosError.message}`,
        );
        break;
      }
    }

    if (useCacheFallback) {
      const cached = this.getCachedUser(userId);
      if (cached) {
        const cachedAtIso = new Date(cached.cachedAt).toISOString();
        this.logger.warn(
          `[CACHE-FALLBACK] Menggunakan data cache untuk user ID ${userId} (cachedAt: ${cachedAtIso})`,
        );
        return {
          user: cached.data,
          source: 'cache-fallback',
          cachedAt: cachedAtIso,
        };
      }
    }

    if (lastError && this.isConnectionRefused(lastError)) {
      throw new HttpException(
        'User Service sedang tidak tersedia',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (lastError && this.isTimeoutError(lastError)) {
      throw new HttpException(
        'User Service timeout',
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }

    throw new HttpException(
      'Gagal berkomunikasi dengan User Service',
      HttpStatus.BAD_GATEWAY,
    );
  }

  async findUserById(
    userId: number,
    options: FindUserOptions = {},
  ): Promise<UserData | null> {
    const result = await this.findUserWithMeta(userId, options);
    return result.user;
  }

  async validateUserExists(userId: number): Promise<boolean> {
    const user = await this.findUserById(userId, { useCacheFallback: false });
    return user !== null;
  }

  async checkHealth(): Promise<UpstreamHealthStatus> {
    const fullUrl = `${this.userServiceUrl}/health`;
    const startTime = Date.now();
    try {
      this.logger.log(`[HEALTH] GET ${fullUrl}`);
      const response = await firstValueFrom(
        this.httpService.get('/health', { timeout: 2000 }),
      );
      const latencyMs = Date.now() - startTime;
      this.logger.log(
        `[HEALTH] GET ${fullUrl} -> ${response.status} (${latencyMs}ms)`,
      );
      return {
        status: 'up',
        url: fullUrl,
        latencyMs,
      };
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      const axiosError = error as AxiosError;
      this.logger.warn(
        `[HEALTH] GET ${fullUrl} DOWN (${latencyMs}ms): ${axiosError.code ?? axiosError.message}`,
      );
      return {
        status: 'down',
        url: fullUrl,
        latencyMs,
        message: this.isTimeoutError(axiosError)
          ? 'User Service timeout'
          : 'User Service tidak dapat dihubungi',
      };
    }
  }
}
