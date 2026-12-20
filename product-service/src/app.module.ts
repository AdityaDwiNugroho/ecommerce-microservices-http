import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ProductsModule } from './products/products.module.js';
import { UserClientModule } from './user-client/user-client.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [ProductsModule, UserClientModule, HealthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
