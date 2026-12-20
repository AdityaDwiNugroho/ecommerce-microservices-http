import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { CreateOrderDto } from './dto/create-order.dto.js';
import {
  OrderResponseDto,
  OrderedProductSnapshot,
} from './dto/order-response.dto.js';
import { ProductClientService } from '../product-client/product-client.service.js';

export interface Order {
  id: number;
  productId: number;
  quantity: number;
  customerName: string;
  totalPrice: number;
  status: 'CONFIRMED';
  product: OrderedProductSnapshot;
  createdAt: Date;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private orders: Order[] = [];
  private nextId = 1;

  constructor(private readonly productClientService: ProductClientService) {}

  private toResponse(order: Order): OrderResponseDto {
    return plainToInstance(OrderResponseDto, order, {
      excludeExtraneousValues: true,
    });
  }

  async findAll(): Promise<OrderResponseDto[]> {
    return this.orders.map((order) => this.toResponse(order));
  }

  async findOne(id: number): Promise<OrderResponseDto> {
    const order = this.orders.find((item) => item.id === id);
    if (!order) {
      throw new NotFoundException(`Order dengan ID ${id} tidak ditemukan`);
    }
    return this.toResponse(order);
  }

  async create(createOrderDto: CreateOrderDto): Promise<OrderResponseDto> {
    // 1. Ambil dan validasi keberadaan produk via Product Service
    const product = await this.productClientService.findProductById(
      createOrderDto.productId,
    );

    if (!product) {
      throw new NotFoundException(
        `Produk dengan ID ${createOrderDto.productId} tidak ditemukan`,
      );
    }

    // 2. Validasi ketersediaan stok sebelum membuat order
    if (product.stock < createOrderDto.quantity) {
      throw new BadRequestException(
        `Stok produk "${product.name}" tidak mencukupi (tersedia: ${product.stock}, diminta: ${createOrderDto.quantity})`,
      );
    }

    // 3. Kurangi stok produk via Product Service
    const updatedProduct = await this.productClientService.reduceProductStock(
      createOrderDto.productId,
      createOrderDto.quantity,
    );

    // 4. Simpan order setelah pengurangan stok berhasil
    const order: Order = {
      id: this.nextId++,
      productId: createOrderDto.productId,
      quantity: createOrderDto.quantity,
      customerName: createOrderDto.customerName,
      totalPrice: product.price * createOrderDto.quantity,
      status: 'CONFIRMED',
      product: {
        id: product.id,
        name: product.name,
        unitPrice: product.price,
        remainingStock: updatedProduct.stock,
      },
      createdAt: new Date(),
    };

    this.orders.push(order);
    this.logger.log(
      `Order baru dibuat: ID ${order.id} | produk=${product.name} qty=${order.quantity} total=${order.totalPrice} sisaStok=${updatedProduct.stock}`,
    );
    return this.toResponse(order);
  }
}
