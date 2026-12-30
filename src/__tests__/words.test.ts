import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWordLists, splitWords } from "../options/words.ts";
import { TOPICS } from "../options/topics.ts";

test("splitWords trims and drops empties", () => {
  assert.deepEqual(splitWords(" a, b ,,c ,"), ["a", "b", "c"]);
  assert.deepEqual(splitWords(""), []);
});

test("buildWordLists merges typed words with topic words", () => {
  const { likes, dislikes } = buildWordLists(
    { Cooking: "like", Drama: "dislike", Gaming: "neutral" },
    "rust",
    "spam",
  );
  assert.deepEqual(likes, ["rust", ...TOPICS.Cooking!]);
  assert.deepEqual(dislikes, ["spam", ...TOPICS.Drama!]);
});

test("unknown topic is ignored", () => {
  assert.deepEqual(buildWordLists({ Nope: "like" }, "", ""), {
    likes: [],
    dislikes: [],
  });
});
