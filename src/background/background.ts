import type {
  Message,
  RateReply,
  ReaderJob,
  TranscriptReply,
} from "../shared/messages.ts";
import {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  rateTranscript,
  rateVideos,
  type LlmSettings,
  type Video,
} from "../shared/llm.ts";

const BATCH_SIZE = 20;
// Page load plus the 25 seconds readTranscript() waits for the lines.
const READ_TIMEOUT_MS = 45_000;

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

async function readySettings(): Promise<LlmSettings> {
  const settings = await loadSettings();
  if (!settings.apiKey) {
    throw new Error("Enter your API key and click Save.");
  }
  if (!settings.interests) {
    throw new Error("Describe your interests and click Save.");
  }
  return settings;
}

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

async function handleRate(videos: Video[]): Promise<RateReply> {
  try {
    return { ok: true, ratings: await rateVideos(await readySettings(), videos) };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

// Reader tabs this worker opened, by tab ID.
const readers = new Map<
  number,
  { videoId: string; done: (result: string | Error) => void }
>();

// Opens the video in a background tab; content.ts there reads the transcript and sends it back.
async function readInTab(videoId: string): Promise<string> {
  const tab = await chrome.tabs.create({
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
    active: false,
  });
  const tabId = tab.id;
  if (tabId === undefined) {
    throw new Error("Could not open the video.");
  }
  try {
    return await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("The video page took too long.")),
        READ_TIMEOUT_MS,
      );
      readers.set(tabId, {
        videoId,
        done: (result) => {
          clearTimeout(timer);
          if (result instanceof Error) {
            reject(result);
          } else {
            resolve(result);
          }
        },
      });
    });
  } finally {
    readers.delete(tabId);
    chrome.tabs.remove(tabId).catch(() => {}); // already closed by the user
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  readers.get(tabId)?.done(new Error("The video tab was closed."));
});

async function handleTranscript(
  videoId: string,
  title: string,
): Promise<TranscriptReply> {
  const started = Date.now();
  const log = (step: string) =>
    console.log(`Feed Ranker [${videoId}]: ${step} (${Date.now() - started} ms)`);
  log(`transcript check for "${title}"`);
  try {
    const settings = await readySettings(); // fail before opening a tab
    log("opening the video in a background tab");
    // shorten() keeps transcripts near 30,000 characters; the slice is only a backstop.
    const transcript = (await readInTab(videoId)).slice(0, 32_000);
    log(`transcript received: ${transcript.length} chars, asking the AI`);
    const rating = await rateTranscript(settings, title, transcript);
    log(`AI answered: ${JSON.stringify(rating)}`);
    return { ok: true, rating };
  } catch (error) {
    console.warn(
      `Feed Ranker [${videoId}]: check failed after ${Date.now() - started} ms:`,
      errorText(error),
    );
    return { ok: false, error: errorText(error) };
  }
}

chrome.runtime.onMessage.addListener(
  (message: Message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) {
      return false;
    }
    const reader =
      sender.tab?.id === undefined ? undefined : readers.get(sender.tab.id);

    if (message?.type === "readerJob") {
      const job: ReaderJob = reader ? { videoId: reader.videoId } : null;
      sendResponse(job);
      return false;
    }

    if (message?.type === "transcriptRead") {
      if (message.ok && typeof message.transcript === "string" && message.transcript) {
        reader?.done(message.transcript);
      } else {
        reader?.done(new Error(message.ok ? "The transcript was empty." : String(message.error)));
      }
      return false;
    }

    if (message?.type === "rateTranscript") {
      if (typeof message.id !== "string" || typeof message.title !== "string") {
        sendResponse({ ok: false, error: "Not a video." });
        return false;
      }
      handleTranscript(message.id, message.title.slice(0, 300)).then(
        sendResponse,
      );
      return true; // keep the channel open until sendResponse runs
    }

    if (message?.type !== "rateVideos" || !Array.isArray(message.videos)) {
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
