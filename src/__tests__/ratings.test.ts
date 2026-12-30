import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { createChecks, createRatings } from "../content/ratings.ts";
import type { RateReply, TranscriptReply } from "../shared/messages.ts";
import type { Video } from "../content/youtube.ts";

const videos = (count: number): Video[] =>
  Array.from({ length: count }, (_, i) => ({ id: `v${i}`, title: `t${i}` }));

const okFor = (batch: Video[]): RateReply => ({
  ok: true,
  ratings: Object.fromEntries(batch.map((v) => [v.id, { score: 5, reason: "" }])),
  checks: {},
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

const tick = () => new Promise((done) => setImmediate(done));
const done: TranscriptReply = {
  ok: true,
  rating: { score: 7, reason: "", interest: 7, delivers: 7, substance: 7 },
};

test("checks run one at a time and ignore repeat clicks", async () => {
  const started: string[] = [];
  const answers: ((reply: TranscriptReply) => void)[] = [];
  const checks = createChecks((video) => {
    started.push(video.id);
    return new Promise((answer) => answers.push(answer));
  }, () => {});

  checks.want({ id: "a", title: "a" });
  checks.want({ id: "b", title: "b" });
  checks.want({ id: "a", title: "a" });
  assert.deepEqual(started, ["a"]);
  assert.equal(checks.get("b")?.status, "waiting");

  answers[0]!(done);
  await tick();
  assert.equal(checks.get("a")?.status, "done");
  assert.deepEqual(started, ["a", "b"]);
  checks.want({ id: "a", title: "a" });
  assert.deepEqual(started, ["a", "b"]);
});

test("a failed check can be clicked again", async () => {
  let calls = 0;
  const checks = createChecks(async () => {
    calls++;
    throw new Error("No transcript found for this video.");
  }, () => {});
  checks.want({ id: "a", title: "a" });
  await tick();
  assert.deepEqual(checks.get("a"), {
    status: "failed",
    error: "No transcript found for this video.",
  });
  checks.want({ id: "a", title: "a" });
  await tick();
  assert.equal(calls, 2);
});

test("a check answered after reset is dropped", async () => {
  let answer!: (reply: TranscriptReply) => void;
  const checks = createChecks(() => new Promise((done) => (answer = done)), () => {});
  checks.want({ id: "a", title: "a" });
  checks.reset();
  answer(done);
  await tick();
  assert.equal(checks.get("a"), undefined);
});

test("keeps saved scores but stops when the budget runs out", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  mock.method(console, "warn", () => {});
  let calls = 0;
  const ratings = createRatings(async () => {
    calls++;
    return { ...okFor([{ id: "a", title: "a" }]), stopped: "Automatic scoring paused" };
  }, () => {});
  ratings.want({ id: "a", title: "a" });
  ratings.want({ id: "b", title: "b" });
  mock.timers.tick(1000);
  await Promise.resolve();
  ratings.want({ id: "c", title: "c" });
  mock.timers.tick(1000);
  mock.timers.reset();
  assert.equal(ratings.get("a")?.score, 5);
  assert.equal(calls, 1);
});

test("remember() restores a saved check but not over a running one", () => {
  const checks = createChecks(() => new Promise(() => {}), () => {});
  const rating = { score: 7, reason: "", interest: 7, delivers: 7, substance: 7 };
  checks.remember("a", rating);
  assert.equal(checks.get("a")?.status, "done");
  checks.want({ id: "b", title: "b" });
  checks.remember("b", rating);
  assert.equal(checks.get("b")?.status, "checking");
});
