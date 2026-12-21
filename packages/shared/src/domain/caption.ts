export const CAPTION_MAX = 2200;
export const ALT_MAX = 420;

export type CaptionEntity = {
  kind: "hashtag" | "mention";
  value: string;
  start: number;
  end: number;
};

export type ParsedCaption = {
  text: string;
  hashtags: string[];
  mentions: string[];
  entities: CaptionEntity[];
};

const TAG = /(?:^|[\s([{"'])#([\p{L}\p{N}_]{1,50})/gu;
const MENTION = /(?:^|[\s([{"'])@([a-z0-9_]{3,24})/giu;

/** Normalises whitespace and strips control characters without touching emoji or accents. */
export function cleanCaption(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function captionLength(input: string): number {
  return [...cleanCaption(input)].length;
}

export function captionProblem(input: string): "too_long" | null {
  return captionLength(input) > CAPTION_MAX ? "too_long" : null;
}

export function parseCaption(input: string): ParsedCaption {
  const text = cleanCaption(input);
  const hashtags: string[] = [];
  const mentions: string[] = [];
  const entities: CaptionEntity[] = [];

  for (const match of text.matchAll(TAG)) {
    const value = (match[1] ?? "").toLowerCase();
    if (!value) continue;
    const start = (match.index ?? 0) + match[0].length - value.length - 1;
    entities.push({ kind: "hashtag", value, start, end: start + value.length + 1 });
    if (!hashtags.includes(value)) hashtags.push(value);
  }

  for (const match of text.matchAll(MENTION)) {
    const value = (match[1] ?? "").toLowerCase();
    if (!value) continue;
    const start = (match.index ?? 0) + match[0].length - value.length - 1;
    entities.push({ kind: "mention", value, start, end: start + value.length + 1 });
    if (!mentions.includes(value)) mentions.push(value);
  }

  entities.sort((a, b) => a.start - b.start);
  return { text, hashtags, mentions, entities };
}

/** Cursor-safe normalisation for search: lowercase, strip accents, keep word boundaries. */
export function searchNormalize(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s#_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
