import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { ProductClientModule } from '../product-client/product-client.module.js';

@Module({
  imports: [ProductClientModule],
  controllers: [HealthController],
})
export class HealthModule {}
