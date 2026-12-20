import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';

export interface ProductData {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  createdBy: number;
  createdAt?: string;
}

interface WrappedApiResponse<T> {
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
}

export interface UpstreamHealthStatus {
  status: 'up' | 'down';
  url: string;
  latencyMs: number;
  message?: string;
}

@Injectable()
export class ProductClientService {
  private readonly logger = new Logger(ProductClientService.name);
  private readonly productServiceUrl =
    process.env.PRODUCT_SERVICE_URL ?? 'http://localhost:3002';
  private readonly defaultMaxRetries = 3;
  private readonly retryBaseDelayMs = Number(
    process.env.HTTP_RETRY_DELAY_MS ?? 300,
  );

  constructor(private readonly httpService: HttpService) {}

  private extractData<T>(payload: T | WrappedApiResponse<T>): T {
    if (
      payload &&
      typeof payload === 'object' &&
      'data' in payload &&
      payload.data !== undefined
    ) {
      return (payload as WrappedApiResponse<T>).data;
    }
    return payload as T;
  }

  private isConnectionRefused(error: AxiosError): boolean {
    if (
      error.code === 'ECONNREFUSED' ||
      error.code === 'ECONNRESET' ||
      error.code === 'ENOTFOUND'
    ) {
      return true;
    }
    const cause = error.cause as { code?: string } | undefined;
    return cause?.code === 'ECONNREFUSED';
  }

  private isTimeoutError(error: AxiosError): boolean {
    return (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      error.code === 'ERR_CANCELED'
    );
  }

  private isRetryable(error: AxiosError): boolean {
    if (
      error.response?.status &&
      error.response.status >= 400 &&
      error.response.status < 500
    ) {
      return false;
    }
    if (this.isConnectionRefused(error) || this.isTimeoutError(error)) {
      return true;
    }
    return Boolean(error.response?.status && error.response.status >= 500);
  }

  private async delay(ms: number): Promise<void> {
    if (ms <= 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private handleUpstreamError(error: AxiosError): never {
    if (this.isConnectionRefused(error)) {
      throw new HttpException(
        'Product Service sedang tidak tersedia',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (this.isTimeoutError(error)) {
      throw new HttpException(
        'Product Service timeout',
        HttpStatus.GATEWAY_TIMEOUT,
      );
    }

    throw new HttpException(
      'Gagal berkomunikasi dengan Product Service',
      HttpStatus.BAD_GATEWAY,
    );
  }

  async findProductById(productId: number): Promise<ProductData | null> {
    const endpoint = `/products/${productId}`;
    const fullUrl = `${this.productServiceUrl}${endpoint}`;
    let lastError: AxiosError | undefined;

    for (let attempt = 1; attempt <= this.defaultMaxRetries; attempt++) {
      const startTime = Date.now();
      try {
        this.logger.log(
          `[REQ] GET ${fullUrl} (percobaan ${attempt}/${this.defaultMaxRetries})`,
        );

        const response = await firstValueFrom(
          this.httpService.get<ProductData | WrappedApiResponse<ProductData>>(
            endpoint,
          ),
        );

        const duration = Date.now() - startTime;
        const product = this.extractData(response.data);
        this.logger.log(
          `[RES] GET ${fullUrl} -> ${response.status} (${duration}ms) | produk: ${product.name}, stok: ${product.stock}`,
        );
        return product;
      } catch (error) {
        const duration = Date.now() - startTime;
        const axiosError = error as AxiosError;
        lastError = axiosError;

        if (axiosError.response?.status === 404) {
          this.logger.warn(
            `[RES] GET ${fullUrl} -> 404 (${duration}ms) | Produk dengan ID ${productId} tidak ditemukan`,
          );
          return null;
        }

        if (attempt < this.defaultMaxRetries && this.isRetryable(axiosError)) {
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

    this.handleUpstreamError(lastError!);
  }

  async reduceProductStock(
    productId: number,
    quantity: number,
  ): Promise<ProductData> {
    const endpoint = `/products/${productId}/stock`;
    const fullUrl = `${this.productServiceUrl}${endpoint}`;
    const startTime = Date.now();

    try {
      this.logger.log(
        `[REQ] PATCH ${fullUrl} body=${JSON.stringify({ quantity })}`,
      );

      const response = await firstValueFrom(
        this.httpService.patch<ProductData | WrappedApiResponse<ProductData>>(
          endpoint,
          { quantity },
        ),
      );

      const duration = Date.now() - startTime;
      const updatedProduct = this.extractData(response.data);
      this.logger.log(
        `[RES] PATCH ${fullUrl} -> ${response.status} (${duration}ms) | sisa stok: ${updatedProduct.stock}`,
      );
      return updatedProduct;
    } catch (error) {
      const duration = Date.now() - startTime;
      const axiosError = error as AxiosError<{ message?: string | string[] }>;

      if (axiosError.response?.status === 404) {
        this.logger.warn(
          `[RES] PATCH ${fullUrl} -> 404 (${duration}ms) | Produk tidak ditemukan`,
        );
        throw new NotFoundException(
          `Produk dengan ID ${productId} tidak ditemukan`,
        );
      }

      if (axiosError.response?.status === 400) {
        const msg = axiosError.response.data?.message ?? 'Stok tidak mencukupi';
        this.logger.warn(
          `[RES] PATCH ${fullUrl} -> 400 (${duration}ms) | ${JSON.stringify(msg)}`,
        );
        throw new BadRequestException(msg);
      }

      this.logger.error(
        `[ERR] PATCH ${fullUrl} gagal (${duration}ms): ${axiosError.code ?? ''} ${axiosError.message}`,
      );
      this.handleUpstreamError(axiosError);
    }
  }

  async checkHealth(): Promise<UpstreamHealthStatus> {
    const fullUrl = `${this.productServiceUrl}/health`;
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
      return {
        status: 'down',
        url: fullUrl,
        latencyMs,
        message: this.isTimeoutError(axiosError)
          ? 'Product Service timeout'
          : 'Product Service tidak dapat dihubungi',
      };
    }
  }
}
