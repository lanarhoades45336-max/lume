import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { createApp } from "../src/main";

async function main(): Promise<void> {
  const app = await createApp();
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const response = await app.inject({ method: "GET", url: "/v1/openapi.json" });
  if (response.statusCode !== 200) throw new Error(`openapi export failed: ${response.statusCode}`);
  const target = resolve(process.cwd(), "../../docs/openapi.json");
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(response.json(), null, 2)}\n`);
  await app.close();
  process.stdout.write(`wrote ${target}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
