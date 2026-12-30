import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRatings, parseTranscriptRating } from "../shared/llm.ts";

test("keeps good rows, skips bad ones, clamps scores", () => {
  const text = `Sure! {"ratings": [
    {"n": 1, "score": 7.54, "reason": "fits"},
    {"n": 2, "score": "high"},
    {"n": 3, "score": 14, "reason": "great"},
    {"n": 9, "score": 5},
    null
  ]}`;
  assert.deepEqual(parseRatings(text, 3), [
    { score: 7.5, reason: "fits" },
    undefined,
    { score: 10, reason: "great" },
  ]);
});

test("throws on no JSON or no scores", () => {
  assert.throws(() => parseRatings("no idea", 1), /valid JSON/);
  assert.throws(() => parseRatings('{"ratings": []}', 1), /any scores/);
});

test("transcript rating: clamps, weights, and names a missing score", () => {
  const rating = parseTranscriptRating(
    '{"interest": 8, "delivers": 12, "substance": 5, "reason": "Yes, it works."}',
  );
  assert.deepEqual(rating, {
    score: 8, // 8 * 0.5 + 10 * 0.3 + 5 * 0.2
    reason: "Yes, it works.",
    interest: 8,
    delivers: 10,
    substance: 5,
  });
  assert.throws(
    () => parseTranscriptRating('{"interest": 8, "substance": 5}'),
    /"delivers"/,
  );
});
