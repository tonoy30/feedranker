import type { Rating } from "./llm";

export type RateRequest = {
  type: "rateTitle";
  title: string;
};

export type RateReply =
  | { ok: true; rating: Rating }
  | { ok: false; error: string };
