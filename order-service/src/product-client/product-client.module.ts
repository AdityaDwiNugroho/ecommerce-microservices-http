import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ProductClientService } from './product-client.service.js';

@Module({
  imports: [
    HttpModule.registerAsync({
      useFactory: () => ({
        timeout: Number(process.env.HTTP_TIMEOUT_MS ?? 5000),
        maxRedirects: 5,
        baseURL: process.env.PRODUCT_SERVICE_URL ?? 'http://localhost:3002',
      }),
    }),
  ],
  providers: [ProductClientService],
  exports: [ProductClientService],
})
export class ProductClientModule {}
