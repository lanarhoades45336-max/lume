import { Global, Module } from "@nestjs/common";
import { MetricsService } from "./metrics.service";
import { PrismaService } from "./prisma.service";
import { QueueService } from "./queue.service";
import { RedisService } from "./redis.service";

@Global()
@Module({
  providers: [PrismaService, RedisService, QueueService, MetricsService],
  exports: [PrismaService, RedisService, QueueService, MetricsService],
})
export class InfraModule {}
