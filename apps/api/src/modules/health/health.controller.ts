import { Controller, Get, Header } from "@nestjs/common";
import { MetricsService } from "../../infra/metrics.service";
import { PrismaService } from "../../infra/prisma.service";
import { QueueService } from "../../infra/queue.service";
import { RedisService } from "../../infra/redis.service";

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
    private readonly metrics: MetricsService,
  ) {}

  @Get("v1/health")
  async health() {
    const started = Date.now();
    const [db, redis] = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.redis.client.ping(),
    ]);
    const queues = await this.queue.depths().catch(() => ({ media: -1, notify: -1 }));
    this.metrics.queueDepth.labels("media").set(queues.media);
    this.metrics.queueDepth.labels("notify").set(queues.notify);

    const dbOk = db.status === "fulfilled";
    const redisOk = redis.status === "fulfilled" && redis.value === "PONG";
    return {
      status: dbOk && redisOk ? "ok" : "degraded",
      checks: { db: dbOk, redis: redisOk },
      queues,
      latencyMs: Date.now() - started,
    };
  }

  @Get("metrics")
  @Header("content-type", "text/plain; version=0.0.4; charset=utf-8")
  metricsText(): Promise<string> {
    return this.metrics.scrape();
  }
}
