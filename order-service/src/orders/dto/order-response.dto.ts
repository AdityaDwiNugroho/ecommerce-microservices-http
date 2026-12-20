import { Expose } from 'class-transformer';

export interface OrderedProductSnapshot {
  id: number;
  name: string;
  unitPrice: number;
  remainingStock: number;
}

export class OrderResponseDto {
  @Expose()
  readonly id: number;

  @Expose()
  readonly productId: number;

  @Expose()
  readonly quantity: number;

  @Expose()
  readonly customerName: string;

  @Expose()
  readonly totalPrice: number;

  @Expose()
  readonly status: 'CONFIRMED';

  @Expose()
  readonly product: OrderedProductSnapshot;

  @Expose()
  readonly createdAt: Date;
}
