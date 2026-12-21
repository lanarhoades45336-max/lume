import { Counter, collectDefaultMetrics, Histogram, Registry } from "prom-client";

export const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: "lume_worker_" });

export const jobsTotal = new Counter({
  name: "lume_worker_jobs_total",
  help: "Jobs handled by queue and outcome",
  labelNames: ["queue", "outcome"],
  registers: [registry],
});

export const jobDuration = new Histogram({
  name: "lume_worker_job_duration_seconds",
  help: "Job wall clock time",
  labelNames: ["queue"],
  buckets: [0.1, 0.5, 1, 2, 4, 8, 16, 32, 64],
  registers: [registry],
});

export const renditionsTotal = new Counter({
  name: "lume_worker_renditions_total",
  help: "HLS renditions encoded",
  labelNames: ["name"],
  registers: [registry],
});
