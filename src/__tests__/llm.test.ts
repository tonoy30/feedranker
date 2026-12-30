import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRatings } from "../llm.ts";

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
