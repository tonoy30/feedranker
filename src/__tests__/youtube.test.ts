import { test } from "node:test";
import assert from "node:assert/strict";
import { videoId } from "../content/youtube.ts";

test("reads the v param", () => {
  assert.equal(videoId("https://www.youtube.com/watch?v=abc123", false), "abc123");
});

test("skips playlists unless allowed", () => {
  const href = "https://www.youtube.com/watch?v=abc&list=PL1";
  assert.equal(videoId(href, false), null);
  assert.equal(videoId(href, true), "abc");
});
