import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { UserClientModule } from '../user-client/user-client.module.js';

@Module({
  imports: [UserClientModule],
  controllers: [HealthController],
})
export class HealthModule {}
