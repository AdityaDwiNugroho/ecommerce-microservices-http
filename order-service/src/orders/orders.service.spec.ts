import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { OrdersService } from './orders.service.js';
import { ProductClientService } from '../product-client/product-client.service.js';

describe('OrdersService', () => {
  let service: OrdersService;
  const mockFindProductById = vi.fn();
  const mockReduceProductStock = vi.fn();

  beforeEach(async () => {
    mockFindProductById.mockReset();
    mockReduceProductStock.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: ProductClientService,
          useValue: {
            findProductById: mockFindProductById,
            reduceProductStock: mockReduceProductStock,
          },
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  it('should create order and reduce product stock', async () => {
    mockFindProductById.mockResolvedValueOnce({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      createdBy: 1,
    });
    mockReduceProductStock.mockResolvedValueOnce({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 8,
      createdBy: 1,
    });

    const order = await service.create({
      productId: 1,
      quantity: 2,
      customerName: 'Andi Wijaya',
    });

    expect(order.totalPrice).toBe(30000000);
    expect(order.product.remainingStock).toBe(8);
    expect(order.status).toBe('CONFIRMED');
  });

  it('should throw NotFoundException when product does not exist', async () => {
    mockFindProductById.mockResolvedValueOnce(null);

    await expect(
      service.create({ productId: 999, quantity: 1, customerName: 'Andi' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(mockReduceProductStock).not.toHaveBeenCalled();
  });

  it('should throw BadRequestException when stock is insufficient', async () => {
    mockFindProductById.mockResolvedValueOnce({
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 2,
      createdBy: 1,
    });

    await expect(
      service.create({ productId: 1, quantity: 5, customerName: 'Andi' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockReduceProductStock).not.toHaveBeenCalled();
  });
});
