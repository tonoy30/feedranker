import { BADGE, drawBadge } from "./badge.ts";
import type {
  RateReply,
  RateRequest,
  ReaderJob,
  ReaderJobRequest,
  SettingsChanged,
  SettingsRequest,
  TranscriptRead,
  TranscriptReply,
  TranscriptRequest,
} from "../shared/messages.ts";
import {
  CONTENT_DEFAULTS,
  RESCORE_KEYS,
  RETRY_KEY,
  type ContentSettings,
} from "../shared/settings.ts";
import { cardLook, channelRule } from "./filter.ts";
import { createChecks, createRatings } from "./ratings.ts";
import { localScore } from "./score.ts";
import { readTranscript, shorten } from "./transcript.ts";
import { CARDS, readChannel, readVideo, type Video } from "./youtube.ts";


const AI_PAGES = ["/", "/feed/subscriptions"];
const AHEAD_PX = 1000; // also rate cards this far below the screen
const DIM = "ranker-dim";
const HIDE = "ranker-hide";

let settings: ContentSettings = { ...CONTENT_DEFAULTS };

const ratings = createRatings(
  (videos) =>
    chrome.runtime.sendMessage<RateRequest, RateReply>({
      type: "rateVideos",
      videos,
    }),
  (saved) => {
    for (const [id, rating] of Object.entries(saved)) {
      checks.remember(id, rating);
    }
    queueScan();
  },
);

// Only on click: each check costs one AI request and takes 10-15 seconds.
// The background opens the video in its own tab, where readAsReader() below does the reading.
const checks = createChecks(async (video) => {
  const started = Date.now();
  console.log(`Feed Ranker [${video.id}]: check started: ${video.title}`);
  const reply = await chrome.runtime.sendMessage<
    TranscriptRequest,
    TranscriptReply
  >({ type: "rateTranscript", id: video.id, title: video.title });
  console.log(
    `Feed Ranker [${video.id}]: answer after ${Date.now() - started} ms:`,
    reply,
  );
  return reply;
}, queueScan);

// Content scripts may not use storage (see background.ts), so the background sends the safe fields.
async function loadSettings(): Promise<void> {
  const saved = await chrome.runtime
    .sendMessage<SettingsRequest, ContentSettings>({ type: "getSettings" })
    .catch(() => undefined);
  settings = { ...CONTENT_DEFAULTS, ...saved };
}

function setLook(card: HTMLElement, look: "" | "dim" | "hide"): void {
  card.classList.toggle(DIM, look === "dim");
  card.classList.toggle(HIDE, look === "hide");
}

function clearAll(): void {
  document.querySelectorAll(`.${BADGE}`).forEach((badge) => badge.remove());
  document
    .querySelectorAll<HTMLElement>(`.${DIM}, .${HIDE}`)
    .forEach((card) => setLook(card, ""));
}

function nearScreen(card: HTMLElement): boolean {
  const { top, bottom } = card.getBoundingClientRect();
  return bottom > 0 && top < innerHeight + AHEAD_PX; // hidden cards have bottom 0
}

function scan(): void {
  if (!settings.enabled) {
    clearAll();
    return;
  }
  const useAi = AI_PAGES.includes(location.pathname);
  const found: [HTMLElement, Video | null, ReturnType<typeof channelRule>][] = [];

  // Read every position first, then draw, so the browser lays out the page once.
  for (const card of document.querySelectorAll<HTMLElement>(CARDS)) {
    const video = readVideo(card);
    const rule = video
      ? channelRule(readChannel(card), settings.trustedChannels, settings.hiddenChannels)
      : null;
    if (video && !rule && useAi && nearScreen(card)) {
      ratings.want(video); // trusted and hidden channels cost no requests
    }
    found.push([card, video, rule]);
  }

  for (const [card, video, rule] of found) {
    if (!video) {
      card.querySelector(`.${BADGE}`)?.remove();
      setLook(card, "");
      continue;
    }
    const rating = useAi ? ratings.get(video.id) : undefined;
    const check = checks.get(video.id);
    drawBadge(card, video.id, {
      localScore: () => localScore(video.title, settings.likes, settings.dislikes),
      rating,
      check,
      trusted: rule === "trusted",
    });
    const score = check?.status === "done" ? check.rating.score : rating?.score;
    setLook(card, cardLook(rule, score, settings.lowAction, settings.lowScore));
  }
}

let scanQueued = false;

function queueScan(): void {
  if (scanQueued) {
    return;
  }
  scanQueued = true;
  setTimeout(() => {
    scanQueued = false;
    scan();
  }, 300);
}

async function start(): Promise<void> {
  await loadSettings();
  const style = document.createElement("style");
  style.textContent = `
    .${DIM} { opacity: 0.35; transition: opacity 0.2s; }
    .${DIM}:hover { opacity: 1; }
    .${HIDE} { display: none !important; }
  `;
  document.head.append(style);
  scan();
  new MutationObserver(queueScan).observe(document.body, {
    childList: true,
    subtree: true,
  });
  addEventListener("scroll", queueScan, { passive: true });
  // Capture phase on window runs before YouTube's own handlers, so the click never opens the video.
  addEventListener("click", onBadgeClick, true);
}

function onBadgeClick(event: MouseEvent): void {
  const badge =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>(`.${BADGE}`)
      : null;
  if (!badge) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const video = badge.parentElement && readVideo(badge.parentElement);
  if (video) {
    checks.want(video);
  }
}

// In a tab the background opened for a transcript: read it, send it back, and do nothing else.
async function readAsReader(): Promise<boolean> {
  if (location.pathname !== "/watch") {
    return false;
  }
  const job = await chrome.runtime
    .sendMessage<ReaderJobRequest, ReaderJob>({ type: "readerJob" })
    .catch(() => null);
  if (!job || new URLSearchParams(location.search).get("v") !== job.videoId) {
    return false;
  }

  let result: TranscriptRead;
  try {
    result = {
      type: "transcriptRead",
      ok: true,
      transcript: shorten(await readTranscript()),
    };
  } catch (error) {
    result = {
      type: "transcriptRead",
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
  await chrome.runtime.sendMessage(result);
  return true;
}

// The background passes on setting changes: key names only, plus the fields this tab may see.
chrome.runtime.onMessage.addListener((message: SettingsChanged, sender) => {
  if (sender.id !== chrome.runtime.id || message?.type !== "settingsChanged") {
    return false;
  }
  settings = { ...CONTENT_DEFAULTS, ...message.settings };
  if (message.keys.some((key) => RESCORE_KEYS.includes(key))) {
    ratings.reset();
    checks.reset();
  } else if (message.keys.includes(RETRY_KEY)) {
    ratings.reset(); // asks again; the background answers from its cache where it can
  }
  clearAll();
  scan();
  return false;
});

readAsReader().then((isReader) => {
  if (!isReader) {
    start();
  }
});
