export type LowAction = "off" | "dim" | "hide";

// The only settings content.ts gets. It cannot read storage itself, so the API key never reaches YouTube tabs.
export const CONTENT_DEFAULTS = {
  enabled: true,
  likes: [] as string[],
  dislikes: [] as string[],
  lowAction: "dim" as LowAction,
  lowScore: 4,
  trustedChannels: [] as string[],
  hiddenChannels: [] as string[],
};

export type ContentSettings = typeof CONTENT_DEFAULTS;

// These change the AI's answers, so content.ts clears the scores it holds in memory.
export const RESCORE_KEYS = ["interests", "baseUrl", "apiKey", "model"];

// The popup's "Rescore" button: content.ts asks again after an error or a paused budget.
export const RETRY_KEY = "rescore";

// A change to any of these is passed on to the YouTube tabs, by key name only.
export const WATCHED_KEYS = [
  ...Object.keys(CONTENT_DEFAULTS),
  ...RESCORE_KEYS,
  RETRY_KEY,
];
