import type {
  Message,
  RateReply,
  ReaderJob,
  SettingsChanged,
  TranscriptReply,
} from "../shared/messages.ts";
import {
  CONTENT_DEFAULTS,
  WATCHED_KEYS,
  type ContentSettings,
} from "../shared/settings.ts";
import {
  DEFAULT_BASE_URL,
  DEFAULT_MODEL,
  rateTranscript,
  rateVideos,
  type LlmSettings,
  type Rating,
  type TranscriptRating,
  type Video,
} from "../shared/llm.ts";
import {
  CHECK_PREFIX,
  DEFAULT_DAILY_LIMIT,
  KEEP_FOR_CLICKS,
  MAX_AGE_MS,
  SCORE_PREFIX,
  cacheKey,
  todayUsage,
  type Usage,
} from "../shared/cache.ts";

// Only the background, options and popup pages may use storage. Content scripts run inside
// YouTube tabs, so they get their settings by message and never see the API key.
function restrictStorage(): void {
  chrome.storage.local
    .setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" })
    .catch((error) =>
      console.error("Feed Ranker: could not restrict storage:", error),
    );
}
restrictStorage(); // every time the worker starts
// The worker otherwise starts only when needed; this wakes it as the browser opens, before YouTube tabs load.
chrome.runtime.onStartup.addListener(restrictStorage);
chrome.runtime.onInstalled.addListener(restrictStorage);

const BATCH_SIZE = 20;
// Page load plus the 25 seconds readTranscript() waits for the lines.
const READ_TIMEOUT_MS = 45_000;

type Settings = LlmSettings & { dailyLimit: number };

type Cached<T> = T & { at: number }; // Date.now() when saved

async function loadSettings(): Promise<Settings> {
  const saved = await chrome.storage.local.get<Partial<Settings>>([
    "baseUrl",
    "apiKey",
    "model",
    "interests",
    "dailyLimit",
  ]);
  return {
    baseUrl: saved.baseUrl || DEFAULT_BASE_URL,
    apiKey: saved.apiKey ?? "",
    model: saved.model || DEFAULT_MODEL,
    interests: saved.interests ?? "",
    dailyLimit: saved.dailyLimit || DEFAULT_DAILY_LIMIT,
  };
}

async function readySettings(): Promise<Settings> {
  const settings = await loadSettings();
  if (!settings.apiKey) {
    throw new Error("Enter your API key and click Save.");
  }
  if (!settings.interests) {
    throw new Error("Describe your interests and click Save.");
  }
  return settings;
}

// Picks exactly the CONTENT_DEFAULTS fields, so nothing else can slip through.
async function contentSettings(): Promise<ContentSettings> {
  return chrome.storage.local.get<ContentSettings>(CONTENT_DEFAULTS);
}

// Tells every tab that runs content.ts. tabs.query without a URL filter needs no permission;
// tabs without our content script just reject the message.
chrome.storage.onChanged.addListener(async (changes, area) => {
  const keys = Object.keys(changes).filter((key) => WATCHED_KEYS.includes(key));
  if (area !== "local" || keys.length === 0) {
    return;
  }
  const message: SettingsChanged = {
    type: "settingsChanged",
    keys,
    settings: await contentSettings(),
  };
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id !== undefined) {
      chrome.tabs.sendMessage(tab.id, message).catch(() => {});
    }
  }
});

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

async function pruneCache(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const oldest = Date.now() - MAX_AGE_MS;
  const old = Object.keys(all).filter(
    (key) =>
      (key.startsWith(SCORE_PREFIX) || key.startsWith(CHECK_PREFIX)) &&
      !((all[key] as Cached<Rating>).at >= oldest),
  );
  if (old.length) {
    await chrome.storage.local.remove(old);
  }
}

// One update at a time, so requests from several tabs are all counted.
let usageQueue: Promise<unknown> = Promise.resolve();

/** Counts one AI request, or throws if today's budget says not to send it. */
function useRequest(dailyLimit: number, automatic: boolean): Promise<void> {
  const run = usageQueue.then(async () => {
    const { usage: saved } = await chrome.storage.local.get<{ usage?: Usage }>(
      "usage",
    );
    const usage = todayUsage(saved, new Date());
    if (usage.day !== saved?.day) {
      await pruneCache(); // once per UTC day
    }
    const left = dailyLimit - usage.count;
    if (automatic && left <= KEEP_FOR_CLICKS) {
      throw new Error(
        `Automatic scoring paused: ${left} AI requests left today, kept for transcript checks.`,
      );
    }
    if (left <= 0) {
      throw new Error("Daily AI limit reached. It resets at midnight UTC.");
    }
    await chrome.storage.local.set({
      usage: { day: usage.day, count: usage.count + 1 },
    });
  });
  usageQueue = run.catch(() => {});
  return run;
}

async function handleRate(videos: Video[], test: boolean): Promise<RateReply> {
  try {
    const settings = await readySettings();
    const scoreKey = (video: Video) =>
      cacheKey(SCORE_PREFIX, video.id, settings.model, settings.interests);
    const checkKey = (video: Video) =>
      cacheKey(CHECK_PREFIX, video.id, settings.model, settings.interests);

    const ratings: Record<string, Rating> = {};
    const checks: Record<string, TranscriptRating> = {};
    const saved = test
      ? {}
      : await chrome.storage.local.get<Record<string, Cached<TranscriptRating>>>([
          ...videos.map(scoreKey),
          ...videos.map(checkKey),
        ]);
    const missing = videos.filter((video) => {
      const check = saved[checkKey(video)];
      const score = saved[scoreKey(video)];
      if (check) {
        const { at, ...rating } = check;
        checks[video.id] = rating;
      }
      if (score) {
        ratings[video.id] = { score: score.score, reason: score.reason };
      }
      return !score && !check;
    });
    if (missing.length === 0) {
      return { ok: true, ratings, checks };
    }

    try {
      await useRequest(settings.dailyLimit, !test);
    } catch (error) {
      return { ok: true, ratings, checks, stopped: errorText(error) }; // keep what was saved
    }
    const fresh = await rateVideos(settings, missing);
    const save: Record<string, Cached<Rating>> = {};
    for (const video of missing) {
      const rating = fresh[video.id];
      if (rating) {
        ratings[video.id] = rating;
        save[scoreKey(video)] = { ...rating, at: Date.now() };
      }
    }
    if (!test) {
      await chrome.storage.local.set(save);
    }
    return { ok: true, ratings, checks };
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
    const key = cacheKey(CHECK_PREFIX, videoId, settings.model, settings.interests);
    const saved = (await chrome.storage.local.get<Record<string, Cached<TranscriptRating>>>(key))[key];
    if (saved) {
      log("found a saved check");
      const { at, ...rating } = saved;
      return { ok: true, rating };
    }

    log("opening the video in a background tab");
    // shorten() keeps transcripts near 30,000 characters; the slice is only a backstop.
    const transcript = (await readInTab(videoId)).slice(0, 32_000);
    log(`transcript received: ${transcript.length} chars, asking the AI`);
    await useRequest(settings.dailyLimit, false); // a click may use the requests kept back
    const rating = await rateTranscript(settings, title, transcript);
    log(`AI answered: ${JSON.stringify(rating)}`);
    await chrome.storage.local.set({ [key]: { ...rating, at: Date.now() } });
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

    if (message?.type === "getSettings") {
      contentSettings().then(sendResponse);
      return true; // keep the channel open until sendResponse runs
    }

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

    handleRate(videos, message.test === true).then(sendResponse);
    return true; // keep the channel open until sendResponse runs
  },
);
