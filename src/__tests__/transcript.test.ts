import { test } from "node:test";
import assert from "node:assert/strict";
import { shorten } from "../content/transcript.ts";

test("short text is kept whole", () => {
  assert.equal(shorten("hello", 100), "hello");
});

test("long text is sampled evenly and keeps the ending", () => {
  const text = "a".repeat(500) + "END";
  const short = shorten(text, 60, 6);
  assert.equal(short.split(" [...] ").length, 6);
  assert.ok(short.endsWith("END"));
});
