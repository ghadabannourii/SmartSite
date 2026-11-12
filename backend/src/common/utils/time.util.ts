const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/** Parses durations such as `10m`, `7d`, `30s` into milliseconds. */
export function durationToMs(value: string | number, fallbackMs = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallbackMs;
  const match = /^\s*(\d+)\s*(ms|s|m|h|d|w)?\s*$/i.exec(value);
  if (!match) return fallbackMs;
  const amount = Number.parseInt(match[1] ?? '', 10);
  const unit = (match[2] ?? 'ms').toLowerCase();
  return amount * (UNIT_MS[unit] ?? 1);
}

export function addMs(date: Date, ms: number): Date {
  return new Date(date.getTime() + ms);
}
