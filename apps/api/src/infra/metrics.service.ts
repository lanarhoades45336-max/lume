import { Injectable } from "@nestjs/common";
import { Counter, collectDefaultMetrics, Gauge, Histogram, Registry } from "prom-client";

@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpDuration = new Histogram({
    name: "lume_http_request_duration_seconds",
    help: "HTTP latency by route and status",
    labelNames: ["method", "route", "status"],
    buckets: [0.01, 0.025, 0.05, 0.1, 0.2, 0.4, 0.8, 1.5, 3],
    registers: [this.registry],
  });

  readonly httpTotal = new Counter({
    name: "lume_http_requests_total",
    help: "HTTP requests by route and status",
    labelNames: ["method", "route", "status"],
    registers: [this.registry],
  });

  readonly uploads = new Counter({
    name: "lume_uploads_total",
    help: "Upload sessions by kind and outcome",
    labelNames: ["kind", "outcome"],
    registers: [this.registry],
  });

  readonly transcodes = new Counter({
    name: "lume_transcodes_total",
    help: "Transcoding jobs by outcome",
    labelNames: ["outcome"],
    registers: [this.registry],
  });

  readonly transcodeDuration = new Histogram({
    name: "lume_transcode_duration_seconds",
    help: "Wall clock per transcoding job",
    labelNames: ["renditions"],
    buckets: [0.5, 1, 2, 4, 8, 16, 32, 64],
    registers: [this.registry],
  });

  readonly cache = new Counter({
    name: "lume_cache_total",
    help: "Cache lookups by namespace and result",
    labelNames: ["namespace", "result"],
    registers: [this.registry],
  });

  readonly queueDepth = new Gauge({
    name: "lume_queue_depth",
    help: "Jobs waiting or active per queue",
    labelNames: ["queue"],
    registers: [this.registry],
  });

  readonly publishLatency = new Histogram({
    name: "lume_publish_latency_seconds",
    help: "From media upload complete to post ready",
    buckets: [1, 2, 5, 10, 20, 30, 60],
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry, prefix: "lume_" });
  }

  observeHttp(method: string, route: string, status: number, seconds: number): void {
    this.httpDuration.labels(method, route, String(status)).observe(seconds);
    this.httpTotal.labels(method, route, String(status)).inc();
  }

  async scrape(): Promise<string> {
    return this.registry.metrics();
  }
}
