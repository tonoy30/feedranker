import type { RateReply, RateRequest } from "./messages.ts";
import {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  rateVideos,
  type LlmSettings,
} from "./llm.ts";
import type { Video } from "./youtube.ts";

const BATCH_SIZE = 20;

async function loadSettings(): Promise<LlmSettings> {
  const saved = await chrome.storage.local.get<Partial<LlmSettings>>([
    "baseUrl",
    "apiKey",
    "model",
    "interests",
  ]);
  return {
    baseUrl: saved.baseUrl || DEFAULT_BASE_URL,
    apiKey: saved.apiKey ?? "",
    model: saved.model || DEFAULT_MODEL,
    interests: saved.interests ?? "",
  };
}

async function handleRate(videos: Video[]): Promise<RateReply> {
  try {
    const settings = await loadSettings();
    if (!settings.apiKey) {
      throw new Error("Enter your API key and click Save.");
    }
    if (!settings.interests) {
      throw new Error("Describe your interests and click Save.");
    }
    return { ok: true, ratings: await rateVideos(settings, videos) };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

chrome.runtime.onMessage.addListener(
  (message: RateRequest, sender, sendResponse) => {
    if (
      sender.id !== chrome.runtime.id ||
      message?.type !== "rateVideos" ||
      !Array.isArray(message.videos)
    ) {
      return false;
    }
    // Titles come from YouTube: keep only well-formed ones, and not too long.
    const videos = message.videos
      .filter(
        (video) =>
          typeof video?.id === "string" && typeof video.title === "string",
      )
      .slice(0, BATCH_SIZE)
      .map((video) => ({ id: video.id, title: video.title.slice(0, 300) }));

    handleRate(videos).then(sendResponse);
    return true; // keep the channel open until sendResponse runs
  },
);
