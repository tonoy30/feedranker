import { test } from "node:test";
import assert from "node:assert/strict";
import { SCORE_PREFIX, cacheKey, todayUsage, utcDay } from "../shared/cache.ts";

test("cache key changes with the model or the interests", () => {
  const key = cacheKey(SCORE_PREFIX, "abc", "openrouter/free", "rust");
  assert.ok(key.startsWith("score:abc:"));
  assert.equal(key, cacheKey(SCORE_PREFIX, "abc", "openrouter/free", "rust"));
  assert.notEqual(key, cacheKey(SCORE_PREFIX, "abc", "other/model", "rust"));
  assert.notEqual(key, cacheKey(SCORE_PREFIX, "abc", "openrouter/free", "go"));
});

test("usage resets on a new UTC day", () => {
  const late = new Date("2026-12-30T23:59:00Z");
  const next = new Date("2026-12-31T00:01:00Z");
  assert.equal(utcDay(late), "2026-12-30");
  const usage = { day: "2026-12-30", count: 12 };
  assert.equal(todayUsage(usage, late).count, 12);
  assert.deepEqual(todayUsage(usage, next), { day: "2026-12-31", count: 0 });
  assert.deepEqual(todayUsage(undefined, late), { day: "2026-12-30", count: 0 });
});
