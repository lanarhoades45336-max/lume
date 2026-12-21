import { createServer } from "node:http";
import { Queue, Worker } from "bullmq";
import Redis from "ioredis";
import { config, redisConnection } from "./config";
import { processMedia } from "./media/pipeline";
import { jobDuration, jobsTotal, registry } from "./metrics";
import { fanoutPost } from "./notify/fanout";
import { prisma } from "./prisma";
import { getStorage } from "./storage";

const connection = redisConnection();
const cfg = config();
const storage = getStorage();
const redis = new Redis(cfg.REDIS_URL, { maxRetriesPerRequest: null });
const notifyQueue = new Queue("notify", { connection });

const mediaWorker = new Worker(
  "media",
  async (job) => {
    const started = Date.now();
    try {
      const ready = await processMedia(storage, job.data.mediaId as string);
      for (const postId of ready) await notifyQueue.add("fanout", { kind: "fanout", postId });
      jobsTotal.labels("media", "ok").inc();
    } catch (error) {
      jobsTotal.labels("media", "failed").inc();
      throw error;
    } finally {
      jobDuration.labels("media").observe((Date.now() - started) / 1000);
    }
  },
  { connection, concurrency: cfg.MEDIA_CONCURRENCY },
);

const notifyWorker = new Worker(
  "notify",
  async (job) => {
    const started = Date.now();
    try {
      await fanoutPost(redis, job.data.postId as string);
      jobsTotal.labels("notify", "ok").inc();
    } catch (error) {
      jobsTotal.labels("notify", "failed").inc();
      throw error;
    } finally {
      jobDuration.labels("notify").observe((Date.now() - started) / 1000);
    }
  },
  { connection, concurrency: 4 },
);

for (const worker of [mediaWorker, notifyWorker]) {
  worker.on("failed", (job, error) => {
    process.stderr.write(`job ${job?.id} failed: ${error.message}\n`);
  });
}

const server = createServer(async (request, response) => {
  if (request.url === "/metrics") {
    response.writeHead(200, { "content-type": registry.contentType });
    response.end(await registry.metrics());
    return;
  }
  if (request.url === "/healthz") {
    const [media, notify] = await Promise.all([mediaWorker.isRunning(), notifyWorker.isRunning()]);
    response.writeHead(media && notify ? 200 : 503, { "content-type": "application/json" });
    response.end(
      JSON.stringify({ status: media && notify ? "ok" : "degraded", queues: { media, notify } }),
    );
    return;
  }
  response.writeHead(404).end();
});

server.listen(cfg.WORKER_PORT, "0.0.0.0", () => {
  process.stdout.write(`workers listening on :${cfg.WORKER_PORT}\n`);
});

async function shutdown(signal: string): Promise<void> {
  process.stdout.write(`${signal} received, draining\n`);
  server.close();
  await Promise.allSettled([mediaWorker.close(), notifyWorker.close()]);
  await Promise.allSettled([notifyQueue.close(), redis.quit(), prisma.$disconnect()]);
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
