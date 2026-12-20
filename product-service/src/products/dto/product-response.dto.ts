import { Expose } from 'class-transformer';
import type { UserData } from '../../user-client/user-client.service.js';

export class ProductResponseDto {
  @Expose()
  readonly id: number;

  @Expose()
  readonly name: string;

  @Expose()
  readonly slug: string;

  @Expose()
  readonly price: number;

  @Expose()
  readonly stock: number;

  @Expose()
  readonly description?: string;

  @Expose()
  readonly createdBy: number;

  @Expose()
  readonly createdAt: Date;

  @Expose()
  readonly creator?: UserData | null;

  @Expose()
  readonly creatorSource?: 'live' | 'cache-fallback' | 'not-found' | 'unavailable';
}
