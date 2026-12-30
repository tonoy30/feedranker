import type { Rating } from "./llm.ts";
import type { Video } from "./youtube.ts";

export type RateRequest = {
  type: "rateVideos";
  videos: Video[];
};

export type RateReply =
  | { ok: true; ratings: Record<string, Rating> }
  | { ok: false; error: string };
