import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { CreateProductDto } from './dto/create-product.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductResponseDto } from './dto/product-response.dto.js';
import {
  UserClientService,
  UserData,
} from '../user-client/user-client.service.js';

export interface Product {
  id: number;
  name: string;
  slug: string;
  price: number;
  stock: number;
  description?: string;
  createdBy: number;
  createdAt: Date;
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);
  private products: Product[] = [
    {
      id: 1,
      name: 'Laptop',
      slug: 'laptop',
      price: 15000000,
      stock: 10,
      description: 'Laptop gaming',
      createdBy: 1,
      createdAt: new Date(),
    },
  ];
  private nextId = 2;

  constructor(private readonly userClientService: UserClientService) {}

  private toResponse(
    product: Product,
    creator?: UserData | null,
    creatorSource?: 'live' | 'cache-fallback' | 'not-found' | 'unavailable',
  ): ProductResponseDto {
    const payload = {
      ...product,
      ...(creator !== undefined ? { creator } : {}),
      ...(creatorSource !== undefined ? { creatorSource } : {}),
    };
    return plainToInstance(ProductResponseDto, payload, {
      excludeExtraneousValues: true,
    });
  }

  private async enrichWithCreator(product: Product): Promise<ProductResponseDto> {
    try {
      const lookup = await this.userClientService.findUserWithMeta(
        product.createdBy,
        { useCacheFallback: true },
      );
      return this.toResponse(product, lookup.user, lookup.source);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown upstream error';
      this.logger.warn(
        `Gagal mengambil detail user ID ${product.createdBy} untuk produk ID ${product.id}: ${message}`,
      );
      return this.toResponse(product, null, 'unavailable');
    }
  }

  async findAll(): Promise<ProductResponseDto[]> {
    return Promise.all(
      this.products.map((product) => this.enrichWithCreator(product)),
    );
  }

  async findOne(id: number): Promise<ProductResponseDto> {
    const product = this.products.find((p) => p.id === id);
    if (!product) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    return this.enrichWithCreator(product);
  }

  async create(
    createProductDto: CreateProductDto,
  ): Promise<ProductResponseDto> {
    // Validasi user via User Service
    const user = await this.userClientService.findUserById(
      createProductDto.createdBy,
      { useCacheFallback: false },
    );

    if (!user) {
      throw new BadRequestException(
        `User dengan ID ${createProductDto.createdBy} tidak ditemukan`,
      );
    }

    const product: Product = {
      id: this.nextId++,
      ...createProductDto,
      createdAt: new Date(),
    };
    this.products.push(product);
    this.logger.log(
      `Produk baru dibuat: ID ${product.id} (${product.name}) oleh user ${user.name} (ID ${user.id})`,
    );
    return this.toResponse(product, user, 'live');
  }

  async update(
    id: number,
    updateProductDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    const index = this.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }

    if (
      updateProductDto.createdBy !== undefined &&
      updateProductDto.createdBy !== this.products[index].createdBy
    ) {
      const userExists = await this.userClientService.validateUserExists(
        updateProductDto.createdBy,
      );
      if (!userExists) {
        throw new BadRequestException(
          `User dengan ID ${updateProductDto.createdBy} tidak ditemukan`,
        );
      }
    }

    this.products[index] = { ...this.products[index], ...updateProductDto };
    return this.toResponse(this.products[index]);
  }

  async reduceStock(id: number, quantity: number): Promise<ProductResponseDto> {
    const product = this.products.find((p) => p.id === id);
    if (!product) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    if (product.stock < quantity) {
      throw new BadRequestException(
        `Stok produk "${product.name}" tidak mencukupi (tersedia: ${product.stock}, diminta: ${quantity})`,
      );
    }

    product.stock -= quantity;
    this.logger.log(
      `Stok produk ID ${product.id} (${product.name}) berkurang ${quantity}, sisa stok: ${product.stock}`,
    );
    return this.toResponse(product);
  }

  async remove(id: number): Promise<void> {
    const index = this.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NotFoundException(`Produk dengan ID ${id} tidak ditemukan`);
    }
    this.products.splice(index, 1);
  }
}
