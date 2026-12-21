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

export type ComposeMeta = {
  aspect?: string | null;
  offsetX?: number;
  offsetY?: number;
  lut?: string | null;
  adjustments?: { exposure: number; contrast: number; saturation: number; vignette: number } | null;
  text?: { text: string; x: number; y: number; size: number; color: string } | null;
  music?: string | null;
};

const ASPECT_RATIOS: Record<string, number> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "16:9": 16 / 9,
};

/** Same crop maths as the web composer: centre plus a pixel-snapped offset. */
export function cropGeometry(
  width: number,
  height: number,
  aspect: string | null | undefined,
  offsetX = 0,
  offsetY = 0,
): { width: number; height: number; x: number; y: number } {
  const target = aspect ? ASPECT_RATIOS[aspect] : undefined;
  if (!target) return { width, height, x: 0, y: 0 };
  let cropWidth = width;
  let cropHeight = height;
  if (width / height > target) cropWidth = height * target;
  else cropHeight = width / target;
  cropWidth = Math.max(2, Math.round(cropWidth / 2) * 2);
  cropHeight = Math.max(2, Math.round(cropHeight / 2) * 2);
  const slackX = width - cropWidth;
  const slackY = height - cropHeight;
  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  const snap = (value: number) => (Math.abs(value) <= 2 ? 0 : Math.round(value));
  const x = Math.min(slackX, Math.max(0, slackX / 2 + snap((slackX / 2) * clamp(offsetX))));
  const y = Math.min(slackY, Math.max(0, slackY / 2 + snap((slackY / 2) * clamp(offsetY))));
  return { width: cropWidth, height: cropHeight, x: Math.round(x), y: Math.round(y) };
}

const LUT_MATRICES: Record<string, number[][]> = {
  neutral: [
    [1, 0, 0, 0, 0],
    [0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0],
  ],
  ember: [
    [0.94, 0.03, 0, 6],
    [0.01, 0.96, 0, 2],
    [0, 0.02, 0.94, 1],
  ],
  halo: [
    [0.92, 0.02, 0.02, 4],
    [0.01, 0.95, 0.02, 5],
    [0.02, 0.02, 0.94, 4],
  ],
  fade: [
    [0.92, 0.02, 0.02, 10],
    [0.02, 0.92, 0.02, 10],
    [0.02, 0.02, 0.92, 10],
  ],
  mono: [
    [0.3, 0.59, 0.11, 0],
    [0.3, 0.59, 0.11, 0],
    [0.3, 0.59, 0.11, 0],
  ],
  dusk: [
    [0.93, 0, 0.03, 3],
    [0, 0.94, 0.02, 2],
    [0.03, 0.02, 0.93, 3],
  ],
};

function escapeDrawText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/%/g, "\\%");
}

export function composeVideoFilters(
  width: number,
  height: number,
  meta: ComposeMeta | null | undefined,
  fontPath = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
): string[] {
  if (!meta) return [];
  const filters: string[] = [];
  const crop = cropGeometry(width, height, meta.aspect, meta.offsetX, meta.offsetY);
  if (crop.width !== width || crop.height !== height) {
    filters.push(`crop=${crop.width}:${crop.height}:${crop.x}:${crop.y}`);
  }

  const matrix = LUT_MATRICES[meta.lut ?? "neutral"];
  if (matrix && (meta.lut ?? "neutral") !== "neutral") {
    const r = matrix[0] ?? [1, 0, 0, 0];
    const g = matrix[1] ?? [0, 1, 0, 0];
    const b = matrix[2] ?? [0, 0, 1, 0];
    filters.push(
      `colorchannelmixer=rr=${r[0]}:rg=${r[1]}:rb=${r[2]}:gr=${g[0]}:gg=${g[1]}:gb=${g[2]}:br=${b[0]}:bg=${b[1]}:bb=${b[2]}`,
    );
    const lift = ((r[3] ?? 0) + (g[3] ?? 0) + (b[3] ?? 0)) / 3 / 255;
    if (Math.abs(lift) > 0.001) filters.push(`eq=brightness=${lift.toFixed(4)}`);
  }

  const adj = meta.adjustments;
  if (adj && adj.exposure !== 0) {
    const gain = (2 ** adj.exposure).toFixed(3);
    filters.push(
      `lutrgb=r='clip(val*${gain},0,255)':g='clip(val*${gain},0,255)':b='clip(val*${gain},0,255)'`,
    );
  }
  if (adj && (adj.contrast !== 0 || adj.saturation !== 0)) {
    filters.push(
      `eq=contrast=${(1 + adj.contrast).toFixed(3)}:saturation=${(1 + adj.saturation).toFixed(3)}`,
    );
  }
  if (adj && adj.vignette > 0) {
    filters.push(`vignette=angle=PI/${(6.5 - 4.5 * adj.vignette).toFixed(2)}`);
  }

  if (meta.text?.text.trim()) {
    const size = Math.max(12, Math.round(meta.text.size * crop.height));
    const color = meta.text.color.replace("#", "0x");
    filters.push(
      `drawtext=fontfile=${fontPath}:text='${escapeDrawText(meta.text.text.trim())}':fontsize=${size}:fontcolor=${color}:x=(w-text_w)*${meta.text.x.toFixed(3)}:y=(h-text_h)*${meta.text.y.toFixed(3)}:shadowcolor=black@0.45:shadowx=0:shadowy=2`,
    );
  }
  return filters;
}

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
  filters?: string[];
  music?: { path: string; hasAudio: boolean };
};

/** One FFmpeg pass per rung: fMP4 segments, 4s GOP-aligned, VOD playlist. */
export async function transcodeRendition(options: TranscodeOptions): Promise<void> {
  const { input, outputDir, ffmpeg, rendition } = options;
  const segment = options.segmentSeconds ?? 4;
  const gop = segment * 30;

  const chain = [
    ...(options.filters ?? []),
    `scale=${rendition.width}:${rendition.height}:force_original_aspect_ratio=decrease,pad=${rendition.width}:${rendition.height}:(ow-iw)/2:(oh-ih)/2:color=black`,
    "format=yuv420p",
  ].join(",");

  const args = ["-y", "-i", input];
  if (options.music) args.push("-stream_loop", "-1", "-i", options.music.path);
  args.push(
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
  );

  if (options.music) {
    const audio = options.music.hasAudio
      ? "[1:a]volume=0.45[music];[0:a]asplit=2[orig][key];[music][key]sidechaincompress=threshold=0.04:ratio=8:attack=20:release=350[duck];[orig][duck]amix=inputs=2:duration=first:weights=1 0.8[a]"
      : "[1:a]volume=0.45[a]";
    args.push(
      "-filter_complex",
      `[0:v]${chain}[v];${audio}`,
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-shortest",
    );
  } else {
    args.push("-vf", chain);
  }

  args.push(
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
  );

  await run(ffmpeg, args);
}

export async function extractPoster(
  input: string,
  output: string,
  ffmpeg: string,
  atSeconds = 0.5,
  filters: string[] = [],
): Promise<void> {
  const chain = [...filters, "scale='min(1600,iw)':-2", "format=yuvj420p"].join(",");
  await run(ffmpeg, [
    "-y",
    "-ss",
    String(atSeconds),
    "-i",
    input,
    "-frames:v",
    "1",
    "-vf",
    chain,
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
