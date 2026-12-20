import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { ProductClientModule } from '../product-client/product-client.module.js';

@Module({
  imports: [ProductClientModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
