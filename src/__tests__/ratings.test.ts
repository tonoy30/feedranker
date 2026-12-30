import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createRatings } from "../ratings.ts";
import type { RateReply } from "../messages.ts";
import type { Video } from "../youtube.ts";

const videos = (count: number): Video[] =>
  Array.from({ length: count }, (_, i) => ({ id: `v${i}`, title: `t${i}` }));

const okFor = (batch: Video[]): RateReply => ({
  ok: true,
  ratings: Object.fromEntries(batch.map((v) => [v.id, { score: 5, reason: "" }])),
});

test("batches up to 20, one request at a time, each video once", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const sent: Video[][] = [];
  const ratings = createRatings(async (batch) => (sent.push(batch), okFor(batch)), () => {});
  for (const video of [...videos(25), ...videos(25)]) ratings.want(video);

  mock.timers.tick(1000);
  await Promise.resolve();
  await Promise.resolve();
  mock.timers.tick(1000);
  await Promise.resolve();
  mock.timers.reset();

  assert.deepEqual(sent.map((b) => b.length), [20, 5]);
  assert.equal(ratings.get("v24")?.score, 5);
  ratings.want(videos(1)[0]!);
  assert.equal(sent.length, 2);
});

test("stops after a failure until reset", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  mock.method(console, "warn", () => {});
  let calls = 0;
  const ratings = createRatings(async () => (calls++, { ok: false, error: "nope" }), () => {});
  ratings.want({ id: "a", title: "a" });
  mock.timers.tick(1000);
  await Promise.resolve();
  ratings.want({ id: "b", title: "b" });
  mock.timers.tick(1000);
  assert.equal(calls, 1);

  ratings.reset();
  ratings.want({ id: "b", title: "b" });
  mock.timers.tick(1000);
  mock.timers.reset();
  assert.equal(calls, 2);
});

test("ignores an answer that arrives after reset", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let answer!: (reply: RateReply) => void;
  const ratings = createRatings(() => new Promise((done) => (answer = done)), () => {});
  ratings.want({ id: "a", title: "a" });
  mock.timers.tick(1000);
  ratings.reset();
  answer(okFor([{ id: "a", title: "a" }]));
  await Promise.resolve();
  await Promise.resolve();
  mock.timers.reset();
  assert.equal(ratings.get("a"), undefined);
});
