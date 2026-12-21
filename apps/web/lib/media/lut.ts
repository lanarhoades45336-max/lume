import type { LutName } from "./types";

/** 4x5 colour matrix: four output rows of R, G, B, A, offset. */
export type LutMatrix = readonly [
  readonly [number, number, number, number, number],
  readonly [number, number, number, number, number],
  readonly [number, number, number, number, number],
  readonly [number, number, number, number, number],
];

const NEUTRAL: LutMatrix = [
  [1, 0, 0, 0, 0],
  [0, 1, 0, 0, 0],
  [0, 0, 1, 0, 0],
  [0, 0, 0, 1, 0],
];

export const LUTS: Record<LutName, { label: string; matrix: LutMatrix }> = {
  neutral: { label: "Neutral", matrix: NEUTRAL },
  ember: {
    label: "Ember",
    matrix: [
      [0.94, 0.03, 0, 0, 6],
      [0.01, 0.96, 0, 0, 2],
      [0, 0.02, 0.94, 0, 1],
      [0, 0, 0, 1, 0],
    ],
  },
  halo: {
    label: "Halo",
    matrix: [
      [0.92, 0.02, 0.02, 0, 4],
      [0.01, 0.95, 0.02, 0, 5],
      [0.02, 0.02, 0.94, 0, 4],
      [0, 0, 0, 1, 0],
    ],
  },
  fade: {
    label: "Fade",
    matrix: [
      [0.92, 0.02, 0.02, 0, 10],
      [0.02, 0.92, 0.02, 0, 10],
      [0.02, 0.02, 0.92, 0, 10],
      [0, 0, 0, 1, 0],
    ],
  },
  mono: {
    label: "Mono",
    matrix: [
      [0.3, 0.59, 0.11, 0, 0],
      [0.3, 0.59, 0.11, 0, 0],
      [0.3, 0.59, 0.11, 0, 0],
      [0, 0, 0, 1, 0],
    ],
  },
  dusk: {
    label: "Dusk",
    matrix: [
      [0.93, 0, 0.03, 0, 3],
      [0, 0.94, 0.02, 0, 2],
      [0.03, 0.02, 0.93, 0, 3],
      [0, 0, 0, 1, 0],
    ],
  },
};

export function transformPixel(
  matrix: LutMatrix,
  r: number,
  g: number,
  b: number,
  a = 255,
): [number, number, number, number] {
  const row = (values: readonly [number, number, number, number, number]) =>
    values[0] * r + values[1] * g + values[2] * b + values[3] * a + values[4];
  return [row(matrix[0]), row(matrix[1]), row(matrix[2]), row(matrix[3])];
}

export function applyMatrix(data: Uint8ClampedArray, matrix: LutMatrix): void {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const a = data[i + 3] ?? 0;
    const [rr, rg, rb, ra, ro] = matrix[0];
    const [gr, gg, gb, ga, go] = matrix[1];
    const [br, bg, bb, ba, bo] = matrix[2];
    const [ar, ag, ab, aa, ao] = matrix[3];
    data[i] = rr * r + rg * g + rb * b + ra * a + ro;
    data[i + 1] = gr * r + gg * g + gb * b + ga * a + go;
    data[i + 2] = br * r + bg * g + bb * b + ba * a + bo;
    data[i + 3] = ar * r + ag * g + ab * b + aa * a + ao;
  }
}

export function applyLut(data: Uint8ClampedArray, name: LutName): void {
  if (name === "neutral") return;
  applyMatrix(data, LUTS[name].matrix);
}

export function matrixToColorChannelMixer(matrix: LutMatrix): string {
  const round = (value: number) => Number(value.toFixed(4));
  const [r, g, b, a] = matrix;
  return [
    `rr=${round(r[0])}`,
    `rg=${round(r[1])}`,
    `rb=${round(r[2])}`,
    `ra=${round(r[3])}`,
    `gr=${round(g[0])}`,
    `gg=${round(g[1])}`,
    `gb=${round(g[2])}`,
    `ga=${round(g[3])}`,
    `br=${round(b[0])}`,
    `bg=${round(b[1])}`,
    `bb=${round(b[2])}`,
    `ba=${round(b[3])}`,
    `ar=${round(a[0])}`,
    `ag=${round(a[1])}`,
    `ab=${round(a[2])}`,
    `aa=${round(a[3])}`,
  ].join(":");
}
