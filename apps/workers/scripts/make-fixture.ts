import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { run } from "../src/media/ffmpeg";

/** 6s 1280x720 test clip with motion + tone, used by the pipeline tests. */
async function main(): Promise<void> {
  const target = resolve(process.cwd(), "../../fixtures/sample.mp4");
  await mkdir(dirname(target), { recursive: true });
  await run("ffmpeg", [
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=size=1280x720:rate=30:duration=6",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=6",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-shortest",
    target,
  ]);
  process.stdout.write(`wrote ${target}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
