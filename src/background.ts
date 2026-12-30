import type { RateReply, RateRequest } from "./messages.ts";
import { DEFAULT_BASE_URL, rateTitle } from "./llm.ts";

type LlmSettings = {
  baseUrl: string;
  apiKey: string;
  model: string;
  interests: string;
};

async function handleRate(title: string): Promise<RateReply> {
  try {
    const saved = await chrome.storage.local.get<Partial<LlmSettings>>([
      "baseUrl",
      "apiKey",
      "model",
      "interests",
    ]);
    if (!saved.apiKey) {
      throw new Error("Enter your API key and click Save.");
    }
    if (!saved.interests) {
      throw new Error("Describe your interests and click Save.");
    }

    // The order must match rateTitle's parameters
    const rating = await rateTitle(
      saved.baseUrl || DEFAULT_BASE_URL,
      saved.apiKey,
      saved.model || "openrouter/free",
      saved.interests,
      title,
    );
    return { ok: true, rating };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

chrome.runtime.onMessage.addListener(
  (message: RateRequest, _sender, sendResponse) => {
    if (message.type !== "rateTitle") {
      return false;
    }
    handleRate(message.title).then(sendResponse);
    return true; // keep the channel open until sendResponse runs
  },
);
