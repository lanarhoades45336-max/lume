export type Cursor = { createdAt: string; id: string };

const SEPARATOR = "|";

const toBase64Url = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (value: string): string | null => {
  try {
    const padded = value
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
};

export function encodeCursor(cursor: Cursor): string {
  return toBase64Url(`${cursor.createdAt}${SEPARATOR}${cursor.id}`);
}

export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  const decoded = fromBase64Url(raw);
  if (!decoded) return null;
  const at = decoded.lastIndexOf(SEPARATOR);
  if (at <= 0) return null;
  const createdAt = decoded.slice(0, at);
  const id = decoded.slice(at + 1);
  if (!id || Number.isNaN(Date.parse(createdAt))) return null;
  return { createdAt: new Date(createdAt).toISOString(), id };
}

export function isAfter(cursor: Cursor, row: { createdAt: string; id: string }): boolean {
  if (row.createdAt === cursor.createdAt) return row.id < cursor.id;
  return row.createdAt < cursor.createdAt;
}

export function nextCursor(rows: Array<{ createdAt: string; id: string }>): Cursor | null {
  const last = rows.at(-1);
  return last ? { createdAt: last.createdAt, id: last.id } : null;
}
