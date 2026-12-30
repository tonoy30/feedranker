import { test } from "node:test";
import assert from "node:assert/strict";
import { localScore } from "../content/score.ts";

test("neutral title scores 5", () => {
  assert.equal(localScore("Random vlog", ["python"], ["drama"]), 5);
});

test("likes add 2, dislikes subtract 3", () => {
  assert.equal(localScore("Python coding tips", ["python", "coding"], []), 9);
  assert.equal(localScore("Python drama", ["python"], ["drama"]), 4);
});

test("clamps to 0..10", () => {
  assert.equal(localScore("a b c", ["a", "b", "c"], []), 10);
  assert.equal(localScore("x y", [], ["x", "y"]), 0);
});

test("matches whole words only, case-insensitive", () => {
  assert.equal(localScore("Said hello", ["ai"], []), 5);
  assert.equal(localScore("New AI model", ["ai"], []), 7);
});

test("escapes regex characters and handles multi-word phrases", () => {
  assert.equal(localScore("Learning C++ today", ["c++"], []), 7);
  assert.equal(localScore("Intro to machine learning", ["machine learning"], []), 7);
});
