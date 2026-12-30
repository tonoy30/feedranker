import type { Rating } from "./llm.ts";
import type { RateReply } from "./messages.ts";
import type { Video } from "./youtube.ts";

export const BATCH_SIZE = 20;
const WAIT_MS = 1000; // gather cards for a while, so a request carries many titles

/** Collects videos into batches, sends one batch at a time, and stops after a failure. */
export function createRatings(
  send: (videos: Video[]) => Promise<RateReply>,
  onRated: () => void,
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
      onRated();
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
