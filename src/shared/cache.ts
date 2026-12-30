export const SCORE_PREFIX = "score:"; // title-only AI scores
export const CHECK_PREFIX = "check:"; // transcript checks
export const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export const DEFAULT_DAILY_LIMIT = 50; // OpenRouter's free models
export const KEEP_FOR_CLICKS = 10; // automatic scoring stops when this many requests are left

export type Usage = {
  day: string; // UTC date, e.g. "2026-12-30"
  count: number; // requests sent that day, failed ones included
};

/** FNV-1a. Not for security, only to tell settings apart. */
export function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/** Changing the model or the interests gives new keys, so the feed is rescored. */
export function cacheKey(
  prefix: string,
  videoId: string,
  model: string,
  interests: string,
): string {
  return `${prefix}${videoId}:${hashText(`${model}\n${interests}`)}`;
}

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayUsage(saved: Usage | undefined, now: Date): Usage {
  const day = utcDay(now);
  return saved?.day === day ? saved : { day, count: 0 };
}

export function usageText(saved: Usage | undefined, limit: number): string {
  const { count } = todayUsage(saved, new Date());
  return `Today: ${count} of ${limit} AI requests. Resets at midnight UTC.`;
}
