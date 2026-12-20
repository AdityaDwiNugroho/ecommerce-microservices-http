import { Controller, Get } from '@nestjs/common';
import { ProductClientService } from '../product-client/product-client.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly productClientService: ProductClientService) {}

  @Get()
  async check() {
    const productServiceHealth = await this.productClientService.checkHealth();
    const overallStatus = productServiceHealth.status === 'up' ? 'ok' : 'degraded';

    return {
      status: overallStatus,
      service: 'order-service',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies: {
        productService: productServiceHealth,
      },
    };
  }
}
