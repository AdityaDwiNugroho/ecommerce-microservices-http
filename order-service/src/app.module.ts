import { Module } from '@nestjs/common';
import { OrdersModule } from './orders/orders.module.js';
import { ProductClientModule } from './product-client/product-client.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [OrdersModule, ProductClientModule, HealthModule],
})
export class AppModule {}
