import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";
import { config } from "../config";

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;
  readonly publisher: Redis;

  constructor() {
    const url = config().REDIS_URL;
    this.client = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
    this.publisher = new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: false });
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    await this.publisher.publish(channel, JSON.stringify(payload));
  }

  /** Fixed-window counter. Returns the remaining budget and the window reset in seconds. */
  async hit(
    key: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number; reset: number }> {
    const count = await this.client.incr(key);
    if (count === 1) await this.client.expire(key, windowSeconds);
    const ttl = await this.client.ttl(key);
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      reset: ttl < 0 ? windowSeconds : ttl,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.client.quit(), this.publisher.quit()]);
  }
}
