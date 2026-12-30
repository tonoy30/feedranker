import type { Rating, TranscriptRating, Video } from "./llm.ts";

export type RateRequest = {
  type: "rateVideos";
  videos: Video[];
};

export type RateReply =
  | { ok: true; ratings: Record<string, Rating> }
  | { ok: false; error: string };

// Feed tab -> background: open the video in a tab, read its transcript, rate it.
export type TranscriptRequest = {
  type: "rateTranscript";
  id: string;
  title: string;
};

export type TranscriptReply =
  | { ok: true; rating: TranscriptRating }
  | { ok: false; error: string };

// Any watch tab -> background: "did you open me to read a transcript?"
export type ReaderJobRequest = {
  type: "readerJob";
};

export type ReaderJob = { videoId: string } | null;

// Reader tab -> background: the transcript, already shortened, or why it failed.
export type TranscriptRead = { type: "transcriptRead" } & (
  | { ok: true; transcript: string }
  | { ok: false; error: string }
);

export type Message =
  | RateRequest
  | TranscriptRequest
  | ReaderJobRequest
  | TranscriptRead;
