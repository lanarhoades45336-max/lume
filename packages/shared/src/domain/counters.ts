/** Compact counters for UI: 999 -> "999", 1000 -> "1k", 1250 -> "1.2k", 1_000_000 -> "1M". */
export function compactCount(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0";
  const n = Math.floor(value);
  if (n < 1000) return String(n);
  if (n < 10_000) return `${trim(n / 1000)}k`;
  if (n < 1_000_000) return `${Math.floor(n / 1000)}k`;
  if (n < 10_000_000) return `${trim(n / 1_000_000)}M`;
  return `${Math.floor(n / 1_000_000)}M`;
}

function trim(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${compactCount(count)} ${count === 1 ? singular : plural}`;
}

/** "3h", "2d", "5m" — short relative time for dense UI. */
export function shortAgo(iso: string, now = Date.now()): string {
  const delta = Math.max(0, now - Date.parse(iso));
  const minutes = Math.floor(delta / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  return new Date(iso).toISOString().slice(0, 10);
}
