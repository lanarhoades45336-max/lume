#!/usr/bin/env node
/**
 * Lume design tokens: one DTCG source -> CSS, TS, Swift and Kotlin.
 *
 * Dependency-free on purpose: the source is DTCG JSON and the targets are four
 * fixed files, so a plugin surface would only add failure modes. Every emitter
 * records the canonical token id it wrote; `--check` asserts the four platforms
 * cover the same id set, which is what "one source of truth" has to mean.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOKENS_DIR = join(ROOT, "tokens");
const DIST = join(ROOT, "dist");
const CHECK_ONLY = process.argv.includes("--check");
const CONTRAST_ONLY = process.argv.includes("--contrast");

const COLOR_GROUPS = new Set(["ink", "ember", "halo", "success", "danger", "white", "black"]);

/* ---------- source ---------- */

const isToken = (node) => node && typeof node === "object" && "$value" in node;

async function readSource() {
  const files = (await readdir(TOKENS_DIR)).filter((f) => f.endsWith(".json")).sort();
  const merged = {};
  for (const file of files)
    deepMerge(merged, JSON.parse(await readFile(join(TOKENS_DIR, file), "utf8")));
  return merged;
}

function deepMerge(target, source) {
  for (const [key, value] of Object.entries(source)) {
    if (isToken(value) || value === null || typeof value !== "object" || Array.isArray(value)) {
      target[key] = value;
    } else {
      target[key] ??= {};
      deepMerge(target[key], value);
    }
  }
}

function flatten(node, path = [], out = new Map()) {
  for (const [key, value] of Object.entries(node)) {
    const next = [...path, key];
    if (isToken(value)) out.set(next.join("."), value);
    else if (value && typeof value === "object" && !Array.isArray(value)) flatten(value, next, out);
  }
  return out;
}

function resolve(value, flat, seen = new Set()) {
  if (typeof value === "string" && /^\{[^}]+\}$/.test(value)) {
    const ref = value.slice(1, -1);
    if (seen.has(ref)) throw new Error(`Circular token alias: ${ref}`);
    seen.add(ref);
    const target = flat.get(ref);
    if (!target) throw new Error(`Unresolved token alias: ${ref}`);
    return resolve(target.$value, flat, seen);
  }
  if (Array.isArray(value)) return value.map((v) => resolve(v, flat, seen));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(v, flat, seen)]));
  }
  return value;
}

/* ---------- colour maths ---------- */

function parseOklch(input) {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/.exec(
    input.trim(),
  );
  if (!match) throw new Error(`Unsupported colour syntax: ${input}`);
  return {
    l: +match[1],
    c: +match[2],
    h: +match[3],
    alpha: match[4] === undefined ? 1 : +match[4],
  };
}

function oklchToLinearSrgb({ l, c, h }) {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    g: -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    b: -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  };
}

const encodeGamma = (x) =>
  Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));

export function toSrgb(color) {
  const { l, c, h, alpha } = parseOklch(color);
  const lin = oklchToLinearSrgb({ l, c, h });
  return { r: encodeGamma(lin.r), g: encodeGamma(lin.g), b: encodeGamma(lin.b), a: alpha };
}

const hex2 = (n) =>
  Math.round(n * 255)
    .toString(16)
    .padStart(2, "0");
const toHex = (color) => {
  const { r, g, b } = toSrgb(color);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
};
const toArgb = (color) => {
  const { r, g, b, a } = toSrgb(color);
  return `0x${hex2(a)}${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();
};

export function relativeLuminance(color) {
  const { r, g, b } = toSrgb(color);
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(fg, bg) {
  const a = relativeLuminance(fg);
  const b = relativeLuminance(bg);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/* ---------- spring maths ---------- */

export function springCurve({ stiffness, damping, mass, settleMs }, samples = 48) {
  const omega = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * (settleMs / 1000);
    let x;
    if (zeta < 1) {
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      x =
        1 -
        Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
    } else if (Math.abs(zeta - 1) < 1e-6) {
      x = 1 - Math.exp(-omega * t) * (1 + omega * t);
    } else {
      const root = Math.sqrt(zeta * zeta - 1);
      const r1 = -omega * (zeta - root);
      const r2 = -omega * (zeta + root);
      x = 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
    }
    points.push(i === samples ? 1 : x);
  }
  return points;
}

/* ---------- naming ---------- */

const words = (parts) =>
  parts
    .join("-")
    .replace(/[^a-zA-Z0-9-]/g, "-")
    .split("-")
    .filter(Boolean)
    .map((p) => p.toLowerCase());

const kebab = (parts) => words(parts).join("-");

function camel(parts) {
  return words(parts)
    .map((w, i) => {
      if (i === 0) return /^\d/.test(w) ? `n${w}` : w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join("");
}

/** Swift/Kotlin live inside per-group enums, so a numeric key needs the group as prefix. */
function enumName(id) {
  const sub = id.kind === "semantic" ? id.parts.slice(2) : id.parts.slice(1);
  return /^\d/.test(sub[0] ?? "") ? camel([id.parts[0], ...sub]) : camel(sub);
}

/** Canonical per-platform name. Emitters and the parity check share this. */
const names = {
  css: (id) => {
    const p = id.parts;
    switch (id.kind) {
      case "semantic":
        return `--color-${kebab(p.slice(2))}`;
      case "text":
        return `--text-${kebab(p.slice(1))}-size`;
      case "motion":
        return `--${kebab(p.slice(1))}`;
      case "hairline":
        return p[1] === "value" ? "--hairline-width" : "--hairline-alpha";
      default:
        return `--${kebab(p)}`;
    }
  },
  ts: (id) => (id.kind === "semantic" ? camel(id.parts.slice(2)) : camel(id.parts.slice(1))),
  swift: (id) => enumName(id),
  kotlin: (id) => enumName(id),
};

/* ---------- model ---------- */

function buildModel(source) {
  const flat = flatten(source);
  const resolved = new Map();
  for (const [path, token] of flat)
    resolved.set(path, { ...token, $value: resolve(token.$value, flat), path });

  const model = {
    primitives: new Map(),
    semantic: { dark: new Map(), light: new Map() },
    groups: new Map(),
  };
  for (const [path, token] of resolved) {
    const parts = path.split(".");
    const [head] = parts;
    if (head === "semantic") model.semantic[parts[1]].set(parts.slice(2).join("."), token);
    else if (COLOR_GROUPS.has(head)) model.primitives.set(path, token);
    else {
      if (!model.groups.has(head)) model.groups.set(head, new Map());
      model.groups.get(head).set(parts.slice(1).join("."), token);
    }
  }
  return model;
}

const entries = (model, group) => [...(model.groups.get(group) ?? new Map())];

function* allIds(model) {
  for (const path of model.primitives.keys()) yield { kind: "color", path, parts: path.split(".") };
  for (const [group, map] of model.groups) {
    for (const path of map.keys())
      yield { kind: group, path: `${group}.${path}`, parts: [group, ...path.split(".")] };
  }
  for (const theme of ["dark", "light"]) {
    for (const path of model.semantic[theme].keys()) {
      yield {
        kind: "semantic",
        path: `semantic.${theme}.${path}`,
        parts: ["semantic", theme, ...path.split(".")],
      };
    }
  }
}

/* ---------- emitters ---------- */

function emitCss(model, emitted) {
  const lines = ["/* Generated from packages/design-tokens/tokens — do not edit. */", ":root {"];
  const push = (id, value) => {
    lines.push(`  ${names.css(id)}: ${value};`);
    emitted.css.set(id.path, names.css(id));
  };

  for (const [path, token] of model.primitives)
    push({ kind: "color", path, parts: path.split(".") }, token.$value);

  for (const [group, map] of model.groups) {
    for (const [path, token] of map) {
      const id = { kind: group, path: `${group}.${path}`, parts: [group, ...path.split(".")] };
      if (group === "text") {
        const v = token.$value;
        lines.push(`  ${names.css(id)}: ${v.fontSize};`);
        lines.push(`  --text-${kebab(path.split("."))}-family: ${v.fontFamily};`);
        lines.push(`  --text-${kebab(path.split("."))}-line: ${v.lineHeight};`);
        lines.push(`  --text-${kebab(path.split("."))}-tracking: ${v.letterSpacing};`);
        lines.push(`  --text-${kebab(path.split("."))}-weight: ${v.fontWeight};`);
        emitted.css.set(id.path, names.css(id));
      } else if (group === "motion" && path.startsWith("spring.")) {
        push(
          id,
          `linear(${springCurve(token.$value)
            .map((p) => p.toFixed(4))
            .join(", ")})`,
        );
        lines.push(`  --${kebab([...id.parts.slice(1), "ms"])}: ${token.$value.settleMs}ms;`);
      } else if (group === "motion" && path.startsWith("easing.")) {
        const [x1, y1, x2, y2] = token.$value;
        push(id, `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`);
      } else {
        push(id, token.$value);
      }
    }
  }
  lines.push("}", "");

  const theme = (name, selector) => {
    const block = [`${selector} {`, `  color-scheme: ${name};`];
    for (const [path, token] of model.semantic[name]) {
      const id = {
        kind: "semantic",
        path: `semantic.${name}.${path}`,
        parts: ["semantic", name, ...path.split(".")],
      };
      block.push(`  ${names.css(id)}: ${token.$value};`);
      emitted.css.set(id.path, names.css(id));
    }
    block.push("}", "");
    return block;
  };

  lines.push(...theme("dark", ':root, [data-theme="dark"]'));
  lines.push(...theme("light", '[data-theme="light"]'));
  lines.push("@media (prefers-reduced-motion: reduce) {");
  for (const [path] of entries(model, "motion").filter(([p]) => p.startsWith("spring."))) {
    lines.push(`  :root { --${kebab(["motion", path])}: linear(0, 1); }`);
  }
  lines.push("}", "");
  return lines.join("\n");
}

function nestedFrom(map, idFor) {
  const out = {};
  for (const [path, token] of map) {
    const parts = idFor(path);
    let cursor = out;
    for (let i = 0; i < parts.length - 1; i += 1) {
      cursor[parts[i]] ??= {};
      cursor = cursor[parts[i]];
    }
    cursor[parts[parts.length - 1]] = token.$value;
  }
  return out;
}

const safeKey = (key) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? key : JSON.stringify(key));

const literal = (obj, indent = 2) => {
  const pad = " ".repeat(indent);
  const lines = Object.entries(obj).map(([key, value]) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return `${pad}${safeKey(key)}: ${literal(value, indent + 2)},`;
    }
    const raw = typeof value === "string" ? JSON.stringify(value) : String(value);
    return `${pad}${safeKey(key)}: ${raw},`;
  });
  return `{\n${lines.join("\n")}\n${" ".repeat(indent - 2)}}`;
};

function emitTs(model, emitted) {
  for (const id of allIds(model)) emitted.ts.set(id.path, names.ts(id));

  const primitive = nestedFrom(model.primitives, (path) => path.split("."));
  const groups = Object.fromEntries(
    [...model.groups].map(([name, map]) => [name, nestedFrom(map, (path) => path.split("."))]),
  );
  const semantic = {
    dark: nestedFrom(model.semantic.dark, (path) => path.split(".")),
    light: nestedFrom(model.semantic.light, (path) => path.split(".")),
  };
  const vars = (theme) =>
    Object.fromEntries(
      [...model.semantic[theme].keys()].map((path) => [
        camel(path.split(".")),
        `var(--color-${kebab(path.split("."))})`,
      ]),
    );

  return `/* Generated from packages/design-tokens/tokens — do not edit. */
export const color = ${literal(primitive)} as const;
export const space = ${literal(groups.space ?? {})} as const;
export const radius = ${literal(groups.radius ?? {})} as const;
export const breakpoint = ${literal(groups.breakpoint ?? {})} as const;
export const font = ${literal(groups.font ?? {})} as const;
export const weight = ${literal(groups.weight ?? {})} as const;
export const text = ${literal(groups.text ?? {})} as const;
export const elevation = ${literal(groups.elevation ?? {})} as const;
export const hairline = ${literal(groups.hairline ?? {})} as const;
export const motion = ${literal(groups.motion ?? {})} as const;
export const z = ${literal(groups.z ?? {})} as const;
export const opacity = ${literal(groups.opacity ?? {})} as const;

export const semantic = ${literal(semantic)} as const;
export type ThemeName = keyof typeof semantic;
export type SemanticColor = keyof typeof semantic.dark;

/** CSS custom property references for theme-aware components. */
export const cssVar = {
  dark: ${literal(vars("dark"))},
  light: ${literal(vars("light"))},
} as const;
`;
}

function emitSwift(model, emitted) {
  const record = (id) => emitted.swift.set(id.path, names.swift(id));

  const colorLines = [];
  for (const [path, token] of model.primitives) {
    const id = { kind: "color", path, parts: path.split(".") };
    record(id);
    const { r, g, b, a } = toSrgb(token.$value);
    colorLines.push(
      `    public static let ${names.swift(id)} = Color(.sRGB, red: ${r.toFixed(4)}, green: ${g.toFixed(4)}, blue: ${b.toFixed(4)}, opacity: ${a.toFixed(3)})`,
    );
  }

  const themeBody = (theme) =>
    [...model.semantic[theme]]
      .map(([path, token]) => {
        const id = {
          kind: "semantic",
          path: `semantic.${theme}.${path}`,
          parts: ["semantic", theme, ...path.split(".")],
        };
        record(id);
        const { r, g, b, a } = toSrgb(token.$value);
        return `        ${names.swift(id)}: Color(.sRGB, red: ${r.toFixed(4)}, green: ${g.toFixed(4)}, blue: ${b.toFixed(4)}, opacity: ${a.toFixed(3)}),`;
      })
      .join("\n");

  const fields = [...model.semantic.dark.keys()]
    .map((path) => `    public let ${camel(path.split("."))}: Color`)
    .join("\n");

  const dims = (group) =>
    entries(model, group)
      .filter(([, token]) => /px$|rem$|^0$/.test(String(token.$value)))
      .map(([path, token]) => {
        const id = { kind: group, path: `${group}.${path}`, parts: [group, ...path.split(".")] };
        record(id);
        const raw = String(token.$value);
        const pt = raw.endsWith("rem")
          ? Number.parseFloat(raw) * 16
          : raw.endsWith("px")
            ? Number.parseFloat(raw)
            : 0;
        return `    public static let ${names.swift(id)}: CGFloat = ${pt.toFixed(1)}`;
      })
      .join("\n");

  const springs = entries(model, "motion")
    .filter(([path]) => path.startsWith("spring."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      const { stiffness, damping, mass, settleMs } = token.$value;
      return `    public static let ${names.swift(id)} = LumeSpring(stiffness: ${stiffness}, damping: ${damping}, mass: ${mass}, settleMs: ${settleMs})`;
    })
    .join("\n");

  const durations = entries(model, "motion")
    .filter(([path]) => path.startsWith("duration."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      const seconds = Number.parseFloat(String(token.$value)) / 1000;
      return `    public static let ${names.swift(id)}: Double = ${seconds.toFixed(3)}`;
    })
    .join("\n");

  const elevation = entries(model, "elevation")
    .map(([path, token]) => {
      const id = {
        kind: "elevation",
        path: `elevation.${path}`,
        parts: ["elevation", ...path.split(".")],
      };
      record(id);
      const m = /0 (\d+)px (\d+)px oklch\(0 0 0 \/ ([\d.]+)\)/.exec(String(token.$value));
      const [, y, blur, alpha] = m ?? [null, "0", "0", "0.2"];
      return `    public static let ${names.swift(id)} = LumeShadow(y: ${y}, blur: ${blur}, opacity: ${alpha})`;
    })
    .join("\n");

  const hairline = entries(model, "hairline")
    .map(([path, token]) => {
      const id = {
        kind: "hairline",
        path: `hairline.${path}`,
        parts: ["hairline", ...path.split(".")],
      };
      record(id);
      const raw = String(token.$value);
      return `    public static let ${names.swift(id)}: Double = ${Number.parseFloat(raw)}`;
    })
    .join("\n");

  const easing = entries(model, "motion")
    .filter(([path]) => path.startsWith("easing."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      const [x1, y1, x2, y2] = token.$value;
      return `    public static func ${names.swift(id)}(_ duration: Double = 0.2) -> Animation { .timingCurve(${x1}, ${y1}, ${x2}, ${y2}, duration: duration) }`;
    })
    .join("\n");

  const zIndex = entries(model, "z")
    .map(([path, token]) => {
      const id = { kind: "z", path: `z.${path}`, parts: ["z", ...path.split(".")] };
      record(id);
      return `    public static let ${names.swift(id)}: Double = ${token.$value}`;
    })
    .join("\n");

  const opacity = entries(model, "opacity")
    .map(([path, token]) => {
      const id = {
        kind: "opacity",
        path: `opacity.${path}`,
        parts: ["opacity", ...path.split(".")],
      };
      record(id);
      return `    public static let ${names.swift(id)}: Double = ${token.$value}`;
    })
    .join("\n");

  const breakpoints = entries(model, "breakpoint")
    .map(([path, token]) => {
      const id = {
        kind: "breakpoint",
        path: `breakpoint.${path}`,
        parts: ["breakpoint", ...path.split(".")],
      };
      record(id);
      return `    public static let ${names.swift(id)}: CGFloat = ${Number.parseFloat(String(token.$value)).toFixed(1)}`;
    })
    .join("\n");

  const fonts = entries(model, "font")
    .map(([path, token]) => {
      const id = { kind: "font", path: `font.${path}`, parts: ["font", ...path.split(".")] };
      record(id);
      return `    public static let ${names.swift(id)} = ${JSON.stringify(String(token.$value))}`;
    })
    .join("\n");

  const weights = entries(model, "weight")
    .map(([path, token]) => {
      const id = { kind: "weight", path: `weight.${path}`, parts: ["weight", ...path.split(".")] };
      record(id);
      return `    public static let ${names.swift(id)}: Double = ${token.$value}`;
    })
    .join("\n");

  const type = entries(model, "text")
    .map(([path, token]) => {
      const id = { kind: "text", path: `text.${path}`, parts: ["text", ...path.split(".")] };
      record(id);
      const v = token.$value;
      const raw = String(v.fontSize);
      const size = raw.startsWith("clamp") ? 32 : Number.parseFloat(raw) * 16;
      const tracking = Number.parseFloat(String(v.letterSpacing)) || 0;
      return `    public static let ${names.swift(id)} = LumeType(size: ${size.toFixed(1)}, lineHeight: ${v.lineHeight}, tracking: ${tracking}, weight: ${v.fontWeight})`;
    })
    .join("\n");

  return `// Generated from packages/design-tokens/tokens — do not edit.
import SwiftUI

public struct LumeSpring {
    public let stiffness: Double
    public let damping: Double
    public let mass: Double
    public let settleMs: Double

    public init(stiffness: Double, damping: Double, mass: Double, settleMs: Double) {
        self.stiffness = stiffness
        self.damping = damping
        self.mass = mass
        self.settleMs = settleMs
    }

    public var animation: Animation {
        .interpolatingSpring(mass: mass, stiffness: stiffness, damping: damping)
    }
}

public struct LumeType {
    public let size: CGFloat
    public let lineHeight: CGFloat
    public let tracking: CGFloat
    public let weight: Font.Weight

    public init(size: CGFloat, lineHeight: CGFloat, tracking: CGFloat, weight: Double) {
        self.size = size
        self.lineHeight = lineHeight
        self.tracking = tracking
        switch weight {
        case ..<450: self.weight = .regular
        case ..<550: self.weight = .medium
        default: self.weight = .semibold
        }
    }

    public var font: Font { .system(size: size, weight: weight) }
}

public struct LumeShadow {
    public let y: CGFloat
    public let blur: CGFloat
    public let opacity: Double

    public var color: Color { .black.opacity(opacity) }
}

public struct LumeSemanticColors {
${fields}
}

public enum LumeColor {
${colorLines.join("\n")}

    public static let dark = LumeSemanticColors(
${themeBody("dark")}
    )

    public static let light = LumeSemanticColors(
${themeBody("light")}
    )

    public static func semantic(_ scheme: ColorScheme) -> LumeSemanticColors {
        scheme == .dark ? dark : light
    }
}

public enum LumeSpace {
${dims("space")}
}

public enum LumeRadius {
${dims("radius")}
}

public enum LumeBreakpoint {
${breakpoints}
}

public enum LumeFont {
${fonts}
}

public enum LumeWeight {
${weights}
}

public enum LumeMotion {
${durations}
${springs}
${easing}
}

public enum LumeElevation {
${elevation}
}

public enum LumeHairline {
${hairline}
}

public enum LumeZ {
${zIndex}
}

public enum LumeOpacity {
${opacity}
}

public enum LumeTypeScale {
${type}
}
`;
}

function emitKotlin(model, emitted) {
  const record = (id) => emitted.kotlin.set(id.path, names.kotlin(id));

  const colorLines = [...model.primitives]
    .map(([path, token]) => {
      const id = { kind: "color", path, parts: path.split(".") };
      record(id);
      return `    val ${names.kotlin(id)} = Color(${toArgb(token.$value)})`;
    })
    .join("\n");

  const themeBody = (theme) =>
    [...model.semantic[theme]]
      .map(([path, token]) => {
        const id = {
          kind: "semantic",
          path: `semantic.${theme}.${path}`,
          parts: ["semantic", theme, ...path.split(".")],
        };
        record(id);
        return `        ${names.kotlin(id)} = Color(${toArgb(token.$value)}),`;
      })
      .join("\n");

  const fields = [...model.semantic.dark.keys()]
    .map((path) => `    val ${camel(path.split("."))}: Color`)
    .join(",\n");

  const dims = (group) =>
    entries(model, group)
      .filter(([, token]) => /px$|rem$|^0$/.test(String(token.$value)))
      .map(([path, token]) => {
        const id = { kind: group, path: `${group}.${path}`, parts: [group, ...path.split(".")] };
        record(id);
        const raw = String(token.$value);
        const dp = raw.endsWith("rem")
          ? Number.parseFloat(raw) * 16
          : raw.endsWith("px")
            ? Number.parseFloat(raw)
            : 0;
        return `    val ${names.kotlin(id)} = ${dp.toFixed(1)}.dp`;
      })
      .join("\n");

  const elevation = entries(model, "elevation")
    .map(([path, token]) => {
      const id = {
        kind: "elevation",
        path: `elevation.${path}`,
        parts: ["elevation", ...path.split(".")],
      };
      record(id);
      const m = /0 (\d+)px (\d+)px oklch\(0 0 0 \/ ([\d.]+)\)/.exec(String(token.$value));
      const [, y, blur, alpha] = m ?? [null, "0", "0", "0.2"];
      return `    val ${names.kotlin(id)} = LumeShadow(y = ${y}.dp, blur = ${blur}.dp, alpha = ${alpha}f)`;
    })
    .join("\n");

  const hairline = entries(model, "hairline")
    .map(([path, token]) => {
      const id = {
        kind: "hairline",
        path: `hairline.${path}`,
        parts: ["hairline", ...path.split(".")],
      };
      record(id);
      const raw = String(token.$value);
      return `    val ${names.kotlin(id)} = ${Number.parseFloat(raw)}${path === "value" ? ".dp" : "f"}`;
    })
    .join("\n");

  const easing = entries(model, "motion")
    .filter(([path]) => path.startsWith("easing."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      const [x1, y1, x2, y2] = token.$value;
      return `    val ${names.kotlin(id)} = CubicBezierEasing(${x1}f, ${y1}f, ${x2}f, ${y2}f)`;
    })
    .join("\n");

  const zIndex = entries(model, "z")
    .map(([path, token]) => {
      const id = { kind: "z", path: `z.${path}`, parts: ["z", ...path.split(".")] };
      record(id);
      return `    const val ${names.kotlin(id).toUpperCase()} = ${token.$value}`;
    })
    .join("\n");

  const opacity = entries(model, "opacity")
    .map(([path, token]) => {
      const id = {
        kind: "opacity",
        path: `opacity.${path}`,
        parts: ["opacity", ...path.split(".")],
      };
      record(id);
      return `    val ${names.kotlin(id)} = ${token.$value}f`;
    })
    .join("\n");

  const breakpoints = entries(model, "breakpoint")
    .map(([path, token]) => {
      const id = {
        kind: "breakpoint",
        path: `breakpoint.${path}`,
        parts: ["breakpoint", ...path.split(".")],
      };
      record(id);
      return `    val ${names.kotlin(id)} = ${Number.parseFloat(String(token.$value)).toFixed(1)}.dp`;
    })
    .join("\n");

  const fonts = entries(model, "font")
    .map(([path, token]) => {
      const id = { kind: "font", path: `font.${path}`, parts: ["font", ...path.split(".")] };
      record(id);
      return `    const val ${names.kotlin(id).toUpperCase()} = ${JSON.stringify(String(token.$value))}`;
    })
    .join("\n");

  const weights = entries(model, "weight")
    .map(([path, token]) => {
      const id = { kind: "weight", path: `weight.${path}`, parts: ["weight", ...path.split(".")] };
      record(id);
      return `    val ${names.kotlin(id)} = FontWeight(${token.$value})`;
    })
    .join("\n");

  const type = entries(model, "text")
    .map(([path, token]) => {
      const id = { kind: "text", path: `text.${path}`, parts: ["text", ...path.split(".")] };
      record(id);
      const v = token.$value;
      const raw = String(v.fontSize);
      const size = raw.startsWith("clamp") ? 32 : Number.parseFloat(raw);
      const tracking = Number.parseFloat(String(v.letterSpacing)) || 0;
      return `    val ${names.kotlin(id)} = LumeType(size = ${size.toFixed(2)}.sp, lineHeight = ${v.lineHeight}.em, tracking = ${tracking.toFixed(3)}.em, weight = FontWeight(${v.fontWeight}))`;
    })
    .join("\n");

  const springs = entries(model, "motion")
    .filter(([path]) => path.startsWith("spring."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      const { stiffness, damping, mass, settleMs } = token.$value;
      const zeta = damping / (2 * Math.sqrt(stiffness * mass));
      return `    val ${names.kotlin(id)} = LumeSpring(stiffness = ${stiffness}f, dampingRatio = ${zeta.toFixed(3)}f, settleMs = ${settleMs})`;
    })
    .join("\n");

  const durations = entries(model, "motion")
    .filter(([path]) => path.startsWith("duration."))
    .map(([path, token]) => {
      const id = { kind: "motion", path: `motion.${path}`, parts: ["motion", ...path.split(".")] };
      record(id);
      return `    const val ${names.kotlin(id).toUpperCase()} = ${Number.parseFloat(String(token.$value))}L`;
    })
    .join("\n");

  return `// Generated from packages/design-tokens/tokens — do not edit.
package run.lume.design

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.AnimationSpec
import androidx.compose.animation.core.spring
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

data class LumeSpring(val stiffness: Float, val dampingRatio: Float, val settleMs: Long) {
    fun spec(): AnimationSpec<Float> = spring(dampingRatio = dampingRatio, stiffness = stiffness)
}

data class LumeShadow(val y: Dp, val blur: Dp, val alpha: Float)

data class LumeType(val size: TextUnit, val lineHeight: TextUnit, val tracking: TextUnit, val weight: FontWeight)

data class LumeSemanticColors(
${fields}
)

object LumeColor {
${colorLines}

    val dark = LumeSemanticColors(
${themeBody("dark")}
    )

    val light = LumeSemanticColors(
${themeBody("light")}
    )
}

object LumeSpace {
${dims("space")}
}

object LumeRadius {
${dims("radius")}
}

object LumeBreakpoint {
${breakpoints}
}

object LumeFont {
${fonts}
}

object LumeWeight {
${weights}
}

object LumeTypeScale {
${type}
}

object LumeMotion {
${durations}
${springs}
${easing}
}

object LumeElevation {
${elevation}
}

object LumeHairline {
${hairline}
}

object LumeZ {
${zIndex}
}

object LumeOpacity {
${opacity}
}
`;
}

/* ---------- checks ---------- */

const CONTRAST_PAIRS = [
  ["text-primary", "bg", 4.5],
  ["text-secondary", "surface", 4.5],
  ["text-tertiary", "surface", 4.5],
  ["text-primary", "surface-raised", 4.5],
  ["text-inverse", "accent", 4.5],
  ["border-strong", "bg", 3],
  ["focus-ring", "bg", 3],
  ["accent", "bg", 3],
  ["success", "surface", 3],
  ["danger", "surface", 3],
];

function contrastReport(model) {
  const rows = [];
  for (const theme of ["dark", "light"]) {
    for (const [fg, bg, min] of CONTRAST_PAIRS) {
      const fgToken = model.semantic[theme].get(fg);
      const bgToken = model.semantic[theme].get(bg);
      if (!fgToken || !bgToken) continue;
      const ratio = contrastRatio(fgToken.$value, bgToken.$value);
      rows.push({
        theme,
        fg,
        bg,
        ratio,
        min,
        pass: ratio >= min,
        fgHex: toHex(fgToken.$value),
        bgHex: toHex(bgToken.$value),
      });
    }
  }
  return rows;
}

function parityReport(model, emitted) {
  const problems = [];
  const platforms = ["css", "ts", "swift", "kotlin"];
  const expected = new Set([...allIds(model)].map((id) => id.path));
  for (const id of allIds(model)) {
    for (const platform of platforms) {
      if (!emitted[platform].has(id.path)) problems.push(`${platform}: missing ${id.path}`);
    }
  }
  for (const platform of platforms) {
    for (const path of emitted[platform].keys()) {
      if (!expected.has(path)) problems.push(`${platform}: unknown ${path}`);
    }
  }
  return problems;
}

/* ---------- main ---------- */

async function main() {
  const model = buildModel(await readSource());
  const emitted = { css: new Map(), ts: new Map(), swift: new Map(), kotlin: new Map() };

  const outputs = {
    css: emitCss(model, emitted),
    ts: emitTs(model, emitted),
    swift: emitSwift(model, emitted),
    kotlin: emitKotlin(model, emitted),
  };

  const contrast = contrastReport(model);
  const failures = contrast.filter((row) => !row.pass);
  if (CONTRAST_ONLY || !CHECK_ONLY) {
    for (const row of contrast) {
      console.log(
        `${row.pass ? "✓" : "✗"} ${row.theme.padEnd(5)} ${row.fg.padEnd(15)} on ${row.bg.padEnd(14)} ${row.ratio.toFixed(2)}:1 (min ${row.min}) ${row.fgHex}/${row.bgHex}`,
      );
    }
  }

  const parity = parityReport(model, emitted);
  if (parity.length > 0) {
    console.error(`✗ parity: ${parity.length} problem(s)`);
    for (const line of parity.slice(0, 30)) console.error(`  ${line}`);
    process.exitCode = 1;
  }
  if (failures.length > 0) {
    console.error(`✗ contrast: ${failures.length} pair(s) below target`);
    process.exitCode = 1;
  }
  if (CHECK_ONLY || CONTRAST_ONLY) {
    if (!failures.length && !parity.length)
      console.log("✓ tokens: parity and contrast within target");
    return;
  }

  await Promise.all(
    ["web", "ts", "ios", "android"].map((dir) => mkdir(join(DIST, dir), { recursive: true })),
  );
  await writeFile(join(DIST, "web", "tokens.css"), outputs.css);
  await writeFile(join(DIST, "ts", "tokens.ts"), outputs.ts);
  await writeFile(join(DIST, "ios", "LumeTokens.swift"), outputs.swift);
  await writeFile(join(DIST, "android", "Theme.kt"), outputs.kotlin);

  const manifest = {
    generatedAt: new Date().toISOString(),
    counts: {
      primitives: model.primitives.size,
      semanticDark: model.semantic.dark.size,
      semanticLight: model.semantic.light.size,
      groups: Object.fromEntries([...model.groups].map(([k, v]) => [k, v.size])),
    },
    platforms: Object.fromEntries(Object.entries(emitted).map(([k, v]) => [k, v.size])),
    contrast: contrast.map(({ theme, fg, bg, ratio, min, pass }) => ({
      theme,
      fg,
      bg,
      ratio: +ratio.toFixed(2),
      min,
      pass,
    })),
  };
  await writeFile(join(DIST, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`✓ ${emitted.css.size} tokens → css, ts, ios, android`);
}

await main();
