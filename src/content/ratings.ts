import type { Rating, TranscriptRating } from "../shared/llm.ts";
import type { RateReply, TranscriptReply } from "../shared/messages.ts";
import type { Video } from "./youtube.ts";

export const BATCH_SIZE = 20;
const WAIT_MS = 1000; // gather cards for a while, so a request carries many titles

/** Collects videos into batches, sends one batch at a time, and stops after a failure. */
export function createRatings(
  send: (videos: Video[]) => Promise<RateReply>,
  onRated: (checks: Record<string, TranscriptRating>) => void,
) {
  const ratings = new Map<string, Rating>();
  const waiting = new Map<string, Video>();
  const asked = new Set<string>();
  let busy = false;
  let failed = false;
  let generation = 0; // goes up on reset, so a late answer for old settings is dropped
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function flush(): Promise<void> {
    timer = undefined;
    if (busy || failed || waiting.size === 0) {
      return;
    }
    busy = true;
    const sentFor = generation;
    const batch = [...waiting.values()].slice(0, BATCH_SIZE);
    for (const video of batch) {
      waiting.delete(video.id);
      asked.add(video.id);
    }

    let reply: RateReply;
    try {
      reply = await send(batch);
    } catch (error) {
      reply = { ok: false, error: String(error) };
    }
    busy = false;

    if (sentFor === generation) {
      if (!reply.ok) {
        failed = true; // until the page reloads or the settings change
        console.warn(`Feed Ranker: ${reply.error}`);
        return;
      }
      for (const [id, rating] of Object.entries(reply.ratings)) {
        ratings.set(id, rating);
      }
      onRated(reply.checks);
      if (reply.stopped) {
        failed = true; // the daily budget: stop until the page reloads or the settings change
        console.warn(`Feed Ranker: ${reply.stopped}`);
        return;
      }
    }
    schedule();
  }

  function schedule(): void {
    if (!timer && waiting.size > 0) {
      timer = setTimeout(flush, WAIT_MS);
    }
  }

  return {
    get: (id: string): Rating | undefined => ratings.get(id),

    want(video: Video): void {
      if (
        failed ||
        ratings.has(video.id) ||
        asked.has(video.id) ||
        waiting.has(video.id)
      ) {
        return;
      }
      waiting.set(video.id, video);
      schedule();
    },

    reset(): void {
      generation++;
      ratings.clear();
      waiting.clear();
      asked.clear();
      failed = false;
    },
  };
}

export type Check =
  | { status: "waiting" | "checking" }
  | { status: "done"; rating: TranscriptRating }
  | { status: "failed"; error: string };

/** Runs one transcript check at a time, in click order. */
export function createChecks(
  run: (video: Video) => Promise<TranscriptReply>,
  onChange: () => void,
) {
  const checks = new Map<string, Check>();
  const queue: Video[] = [];
  let busy = false;
  let generation = 0; // goes up on reset, so a late answer for old settings is dropped

  async function next(): Promise<void> {
    if (busy) {
      return;
    }
    const video = queue.shift();
    if (!video) {
      return;
    }
    busy = true;
    const sentFor = generation;
    checks.set(video.id, { status: "checking" });
    onChange();

    let reply: TranscriptReply;
    try {
      reply = await run(video);
    } catch (error) {
      reply = {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    busy = false;

    if (sentFor === generation) {
      checks.set(
        video.id,
        reply.ok
          ? { status: "done", rating: reply.rating }
          : { status: "failed", error: reply.error }, // a click tries again
      );
      onChange();
    }
    next();
  }

  return {
    get: (id: string): Check | undefined => checks.get(id),

    /** A check saved earlier. Ignored while that video is waiting or being checked. */
    remember(id: string, rating: TranscriptRating): void {
      const status = checks.get(id)?.status;
      if (status !== "waiting" && status !== "checking") {
        checks.set(id, { status: "done", rating });
      }
    },

    want(video: Video): void {
      const status = checks.get(video.id)?.status;
      if (status && status !== "failed") {
        return; // waiting, checking or done
      }
      checks.set(video.id, { status: "waiting" });
      queue.push(video);
      onChange();
      next();
    },

    reset(): void {
      generation++;
      checks.clear();
      queue.length = 0;
    },
  };
}
