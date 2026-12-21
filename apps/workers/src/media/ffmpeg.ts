import { spawn } from "node:child_process";

export type Probe = {
  width: number;
  height: number;
  durationMs: number;
  codec: string;
  hasAudio: boolean;
};

type Capture = { stdout: string; stderr: string };

export function run(command: string, args: string[], cwd?: string): Promise<Capture> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) return resolve({ stdout, stderr });
      const tail = stderr.split("\n").slice(-12).join("\n");
      reject(new Error(`${command} exited ${code}: ${tail}`));
    });
  });
}

export async function probe(input: string, ffprobe = "ffprobe"): Promise<Probe> {
  const { stdout } = await run(ffprobe, [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    input,
  ]);
  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      duration?: string;
      side_data_list?: Array<{ rotation?: number }>;
      tags?: { rotate?: string };
    }>;
  };

  const video = parsed.streams?.find((stream) => stream.codec_type === "video");
  if (!video?.width || !video.height) throw new Error("no video stream found");

  const rotation = Number(
    video.side_data_list?.find((side) => side.rotation !== undefined)?.rotation ??
      video.tags?.rotate ??
      0,
  );
  const swapped = Math.abs(rotation) % 180 === 90;
  const durationSeconds = Number(parsed.format?.duration ?? video.duration ?? 0);

  return {
    width: swapped ? video.height : video.width,
    height: swapped ? video.width : video.height,
    durationMs: Math.round(durationSeconds * 1000),
    codec: video.codec_name ?? "unknown",
    hasAudio: Boolean(parsed.streams?.some((stream) => stream.codec_type === "audio")),
  };
}

export type Rendition = { name: string; width: number; height: number; bitrateKbps: number };

const LADDER: Array<{ height: number; bitrateKbps: number }> = [
  { height: 1080, bitrateKbps: 4500 },
  { height: 720, bitrateKbps: 2500 },
  { height: 540, bitrateKbps: 1400 },
  { height: 360, bitrateKbps: 800 },
];

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

export function planRenditions(width: number, height: number): Rendition[] {
  const rungs = LADDER.filter((rung) => rung.height <= height);
  if (rungs.length === 0) {
    return [
      { name: `${even(height)}p`, width: even(width), height: even(height), bitrateKbps: 600 },
    ];
  }
  return rungs.map((rung) => ({
    name: `${rung.height}p`,
    height: rung.height,
    width: even((rung.height * width) / height),
    bitrateKbps: rung.bitrateKbps,
  }));
}

export function masterPlaylist(renditions: Rendition[]): string {
  const lines = ["#EXTM3U", "#EXT-X-VERSION:7", "#EXT-X-INDEPENDENT-SEGMENTS"];
  for (const rendition of renditions) {
    const bandwidth = rendition.bitrateKbps * 1000 + 128_000;
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${rendition.width}x${rendition.height},CODECS="avc1.4d401f,mp4a.40.2"`,
      `${rendition.name}/index.m3u8`,
    );
  }
  return `${lines.join("\n")}\n`;
}

export type TranscodeOptions = {
  input: string;
  outputDir: string;
  ffmpeg: string;
  rendition: Rendition;
  segmentSeconds?: number;
};

/** One FFmpeg pass per rung: fMP4 segments, 4s GOP-aligned, VOD playlist. */
export async function transcodeRendition(options: TranscodeOptions): Promise<void> {
  const { input, outputDir, ffmpeg, rendition } = options;
  const segment = options.segmentSeconds ?? 4;
  const gop = segment * 30;

  await run(ffmpeg, [
    "-y",
    "-i",
    input,
    "-vf",
    `scale=${rendition.width}:${rendition.height}:force_original_aspect_ratio=decrease,pad=${rendition.width}:${rendition.height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-profile:v",
    "main",
    "-level",
    "4.1",
    "-b:v",
    `${rendition.bitrateKbps}k`,
    "-maxrate",
    `${Math.round(rendition.bitrateKbps * 1.07)}k`,
    "-bufsize",
    `${Math.round(rendition.bitrateKbps * 1.5)}k`,
    "-g",
    String(gop),
    "-keyint_min",
    String(gop),
    "-sc_threshold",
    "0",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    "-ac",
    "2",
    "-ar",
    "48000",
    "-f",
    "hls",
    "-hls_time",
    String(segment),
    "-hls_playlist_type",
    "vod",
    "-hls_segment_type",
    "fmp4",
    "-hls_fmp4_init_filename",
    "init.mp4",
    "-hls_segment_filename",
    `${outputDir}/seg_%05d.m4s`,
    `${outputDir}/index.m3u8`,
  ]);
}

export async function extractPoster(
  input: string,
  output: string,
  ffmpeg: string,
  atSeconds = 0.5,
): Promise<void> {
  await run(ffmpeg, [
    "-y",
    "-ss",
    String(atSeconds),
    "-i",
    input,
    "-frames:v",
    "1",
    "-vf",
    "scale='min(1600,iw)':-2",
    output,
  ]);
}

export async function extractStoryboard(
  input: string,
  output: string,
  ffmpeg: string,
): Promise<void> {
  await run(ffmpeg, [
    "-y",
    "-i",
    input,
    "-vf",
    "fps=1/2,scale=320:-2,tile=5x4:padding=4:margin=4",
    "-frames:v",
    "1",
    output,
  ]);
}

export function storyboardVtt(durationMs: number, file = "storyboard.jpg"): string {
  const cellWidth = 320;
  const cellHeight = 180;
  const margin = 4;
  const padding = 4;
  const intervalSeconds = 2;
  const columns = 5;

  const lines = ["WEBVTT", ""];
  const frames = Math.ceil(durationMs / 1000 / intervalSeconds);
  for (let index = 0; index < Math.min(frames, 20); index += 1) {
    const start = index * intervalSeconds;
    const end = Math.min(start + intervalSeconds, Math.ceil(durationMs / 1000));
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = margin + column * (cellWidth + padding);
    const y = margin + row * (cellHeight + padding);
    lines.push(
      `${timestamp(start)} --> ${timestamp(end)}`,
      `${file}#xywh=${x},${y},${cellWidth},${cellHeight}`,
      "",
    );
  }
  return `${lines.join("\n")}\n`;
}

function timestamp(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const millis = Math.round((seconds - Math.floor(seconds)) * 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${String(millis).padStart(3, "0")}`;
}

const pad = (value: number): string => String(value).padStart(2, "0");
