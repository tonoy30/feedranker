import type { Rating, TranscriptRating, Video } from "./llm.ts";
import type { ContentSettings } from "./settings.ts";

export type RateRequest = {
  type: "rateVideos";
  videos: Video[];
  test?: boolean; // the options page's "Test the AI": skips the cache, counts as a manual request
};

export type RateReply =
  | {
      ok: true;
      ratings: Record<string, Rating>;
      checks: Record<string, TranscriptRating>; // saved transcript checks for these videos
      stopped?: string; // set when the daily budget stopped the rest
    }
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

// Content -> background. The reply is ContentSettings: the fields a YouTube tab may see.
export type SettingsRequest = {
  type: "getSettings";
};

// Background -> every tab after a watched setting changed. Key names only, plus the safe fields.
export type SettingsChanged = {
  type: "settingsChanged";
  keys: string[];
  settings: ContentSettings;
};

export type Message =
  | RateRequest
  | TranscriptRequest
  | ReaderJobRequest
  | TranscriptRead
  | SettingsRequest;
