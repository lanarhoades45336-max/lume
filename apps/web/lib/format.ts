const formatter = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function compact(value: number): string {
  return formatter.format(value);
}

export function timeAgo(iso: string): string {
  const seconds = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (seconds < 60) return rtf.format(-seconds, "second");
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86_400) return rtf.format(-Math.round(seconds / 3600), "hour");
  if (seconds < 604_800) return rtf.format(-Math.round(seconds / 86_400), "day");
  if (seconds < 2_592_000) return rtf.format(-Math.round(seconds / 604_800), "week");
  return rtf.format(-Math.round(seconds / 2_592_000), "month");
}

export function duration(ms: number | null): string {
  if (!ms) return "";
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
