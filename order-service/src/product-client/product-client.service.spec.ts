import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { HttpStatus } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProductClientService } from './product-client.service.js';

function createAxiosError(
  message: string,
  code?: string,
  status?: number,
  data?: unknown,
): AxiosError {
  const err = new AxiosError(message, code);
  if (status !== undefined) {
    err.response = {
      data: data ?? { message },
      status,
      statusText: String(status),
      headers: {},
      config: { headers: new AxiosHeaders() },
    };
  }
  return err;
}

function createAxiosResponse<T>(data: T, status = 200): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: 'OK',
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
}

describe('ProductClientService', () => {
  let service: ProductClientService;
  const mockGet = vi.fn();
  const mockPatch = vi.fn();

  beforeEach(async () => {
    process.env.HTTP_RETRY_DELAY_MS = '0';
    mockGet.mockReset();
    mockPatch.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductClientService,
        {
          provide: HttpService,
          useValue: { get: mockGet, patch: mockPatch },
        },
      ],
    }).compile();

    service = module.get<ProductClientService>(ProductClientService);
  });

  it('should unwrap TransformInterceptor envelope on findProductById', async () => {
    const product = {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      createdBy: 1,
    };
    mockGet.mockReturnValueOnce(
      of(
        createAxiosResponse({
          statusCode: 200,
          message: 'Success',
          data: product,
          timestamp: new Date().toISOString(),
        }),
      ),
    );

    const result = await service.findProductById(1);
    expect(result).toEqual(product);
  });

  it('should return null without retry on 404', async () => {
    mockGet.mockReturnValueOnce(
      throwError(() => createAxiosError('Not Found', 'ERR_BAD_REQUEST', 404)),
    );

    const result = await service.findProductById(999);
    expect(result).toBeNull();
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('should retry 3 times on ECONNREFUSED and throw 503', async () => {
    mockGet.mockImplementation(() =>
      throwError(() => createAxiosError('Connection refused', 'ECONNREFUSED')),
    );

    await expect(service.findProductById(1)).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
    expect(mockGet).toHaveBeenCalledTimes(3);
  });

  it('should forward 400 insufficient stock on reduceProductStock', async () => {
    mockPatch.mockReturnValueOnce(
      throwError(() =>
        createAxiosError('Bad Request', 'ERR_BAD_REQUEST', 400, {
          message: 'Stok produk tidak mencukupi',
        }),
      ),
    );

    await expect(service.reduceProductStock(1, 999)).rejects.toMatchObject({
      status: HttpStatus.BAD_REQUEST,
    });
  });
});
