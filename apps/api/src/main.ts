import type { StoragePort } from "@lume/storage";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AppModule } from "./app.module";
import { ApiExceptionFilter } from "./common/errors";
import { config } from "./config";
import { MetricsService } from "./infra/metrics.service";
import { STORAGE } from "./storage/storage.module";

const RANGE = /^bytes=(\d*)-(\d*)$/;

export async function createApp(): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({ bodyLimit: 32 * 1024 * 1024, trustProxy: true });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bufferLogs: false,
  });

  app.enableCors({ origin: [config().PUBLIC_ORIGIN], credentials: true });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  const fastify = app.getHttpAdapter().getInstance();
  fastify.addContentTypeParser(
    ["application/octet-stream"],
    { parseAs: "buffer" },
    (_request, body, done) => {
      done(null, body);
    },
  );

  const metrics = app.get(MetricsService);
  fastify.addHook("onResponse", (request, reply, done) => {
    const route = request.routeOptions?.url ?? request.url;
    metrics.observeHttp(request.method, route, reply.statusCode, reply.elapsedTime / 1000);
    done();
  });

  const storage = app.get<StoragePort>(STORAGE);
  fastify.get("/storage/*", async (request: FastifyRequest, reply: FastifyReply) => {
    const key = decodeURIComponent((request.params as Record<string, string>)["*"] ?? "");
    if (!key || key.includes("..")) return reply.code(400).send({ code: "bad_key" });

    const header = request.headers.range;
    let range: { start: number; end: number } | undefined;
    if (header) {
      const match = RANGE.exec(header);
      const size = await storage.stat(key);
      if (!match || size === null) return reply.code(416).send();
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
        return reply.code(416).header("content-range", `bytes */${size}`).send();
      }
      range = { start, end };
    }

    const object = await storage.getObject(key, range);
    if (!object) return reply.code(404).send({ code: "not_found" });

    reply
      .header("content-type", object.contentType)
      .header("accept-ranges", "bytes")
      .header("cache-control", "public, max-age=31536000, immutable")
      .header("content-length", String(object.size));

    if (range) {
      reply.code(206).header("content-range", `bytes ${range.start}-${range.end}/${object.total}`);
    }
    return reply.send(object.stream);
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Lume API")
    .setDescription("Photo and video social network")
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("v1/docs", app, document, { jsonDocumentUrl: "v1/openapi.json" });

  return app;
}

async function bootstrap(): Promise<void> {
  const app = await createApp();
  await app.listen({ port: config().API_PORT, host: "0.0.0.0" });
}

if (require.main === module) {
  bootstrap().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exit(1);
  });
}
