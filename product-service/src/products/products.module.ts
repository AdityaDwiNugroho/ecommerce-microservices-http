import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';
import { UserClientModule } from '../user-client/user-client.module.js';

@Module({
  imports: [UserClientModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
