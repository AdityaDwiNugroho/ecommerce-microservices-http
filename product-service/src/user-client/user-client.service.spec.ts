import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { HttpException, HttpStatus } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UserClientService, type UserData } from './user-client.service.js';

function createAxiosError(
  message: string,
  code?: string,
  status?: number,
): AxiosError {
  const err = new AxiosError(message, code);
  if (status !== undefined) {
    err.response = {
      data: { message },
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

describe('UserClientService', () => {
  let service: UserClientService;
  const mockGet = vi.fn();

  beforeEach(async () => {
    process.env.HTTP_RETRY_DELAY_MS = '0';
    mockGet.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserClientService,
        {
          provide: HttpService,
          useValue: { get: mockGet },
        },
      ],
    }).compile();

    service = module.get<UserClientService>(UserClientService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should unwrap TransformInterceptor envelope and return UserData', async () => {
    const user: UserData = {
      id: 1,
      name: 'Administrator',
      email: 'admin@example.com',
      role: 'admin',
    };
    mockGet.mockReturnValueOnce(
      of(
        createAxiosResponse({
          statusCode: 200,
          message: 'Success',
          data: user,
          timestamp: new Date().toISOString(),
        }),
      ),
    );

    const result = await service.findUserById(1);
    expect(result).toEqual(user);
    expect(mockGet).toHaveBeenCalledWith('/users/1');
  });

  it('should return null without retrying when User Service returns 404', async () => {
    mockGet.mockReturnValueOnce(
      throwError(() => createAxiosError('Not Found', 'ERR_BAD_REQUEST', 404)),
    );

    const result = await service.findUserById(999);
    expect(result).toBeNull();
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('should retry 3 times on ECONNREFUSED and throw 503', async () => {
    mockGet.mockImplementation(() =>
      throwError(() => createAxiosError('Connection refused', 'ECONNREFUSED')),
    );

    await expect(service.findUserById(1)).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
    });
    expect(mockGet).toHaveBeenCalledTimes(3);
  });

  it('should retry 3 times on timeout and throw 504', async () => {
    mockGet.mockImplementation(() =>
      throwError(() => createAxiosError('timeout exceeded', 'ECONNABORTED')),
    );

    await expect(service.findUserById(1)).rejects.toMatchObject({
      status: HttpStatus.GATEWAY_TIMEOUT,
    });
    expect(mockGet).toHaveBeenCalledTimes(3);
  });

  it('should return cached user as fallback when User Service goes down', async () => {
    const user: UserData = {
      id: 1,
      name: 'Administrator',
      email: 'admin@example.com',
      role: 'admin',
    };
    mockGet.mockReturnValueOnce(of(createAxiosResponse(user)));
    await service.findUserById(1);

    mockGet.mockImplementation(() =>
      throwError(() => createAxiosError('Connection refused', 'ECONNREFUSED')),
    );

    const fallback = await service.findUserWithMeta(1, {
      useCacheFallback: true,
    });
    expect(fallback.source).toBe('cache-fallback');
    expect(fallback.user).toEqual(user);
  });

  it('should throw 502 on upstream 500 error', async () => {
    mockGet.mockImplementation(() =>
      throwError(() =>
        createAxiosError('Internal Server Error', 'ERR_BAD_RESPONSE', 500),
      ),
    );

    try {
      await service.findUserById(1);
      expect.unreachable('Should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    }
  });
});
