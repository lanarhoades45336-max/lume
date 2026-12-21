import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import { config } from "../config";

export const MEDIA_QUEUE = "media";
export const NOTIFY_QUEUE = "notify";

export type MediaJob =
  { kind: "process"; mediaId: string } | { kind: "thumbnail"; mediaId: string };

export type NotifyJob = { kind: "fanout"; postId: string };

function connectionFrom(url: string): {
  host: string;
  port: number;
  password?: string;
  db?: number;
} {
  const parsed = new URL(url);
  return {
    host: parsed.hostname,
    port: Number(parsed.port || 6379),
    password: parsed.password || undefined,
    db: parsed.pathname.length > 1 ? Number(parsed.pathname.slice(1)) : 0,
  };
}

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly media: Queue<MediaJob>;
  private readonly notify: Queue<NotifyJob>;

  constructor() {
    const connection = connectionFrom(config().REDIS_URL);
    this.media = new Queue(MEDIA_QUEUE, {
      connection,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: { age: 3600, count: 500 },
        removeOnFail: { age: 86_400 },
      },
    });
    this.notify = new Queue(NOTIFY_QUEUE, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
      },
    });
  }

  async enqueueMedia(job: MediaJob): Promise<void> {
    await this.media.add(job.kind, job);
  }

  async enqueueNotify(job: NotifyJob): Promise<void> {
    await this.notify.add(job.kind, job);
  }

  async depths(): Promise<{ media: number; notify: number }> {
    const [media, notify] = await Promise.all([
      this.media.getJobCounts(),
      this.notify.getJobCounts(),
    ]);
    return {
      media: (media.waiting ?? 0) + (media.active ?? 0) + (media.delayed ?? 0),
      notify: (notify.waiting ?? 0) + (notify.active ?? 0),
    };
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.media.close(), this.notify.close()]);
  }
}
