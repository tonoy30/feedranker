import { BADGE, drawBadge } from "./badge.ts";
import type {
  RateReply,
  RateRequest,
  ReaderJob,
  ReaderJobRequest,
  TranscriptRead,
  TranscriptReply,
  TranscriptRequest,
} from "../shared/messages.ts";
import { createChecks, createRatings } from "./ratings.ts";
import { localScore } from "./score.ts";
import { readTranscript, shorten } from "./transcript.ts";
import { CARDS, readVideo, type Video } from "./youtube.ts";

type Settings = {
  likes: string[];
  dislikes: string[];
};

const AI_PAGES = ["/", "/feed/subscriptions"];
const AHEAD_PX = 1000; // also rate cards this far below the screen
// Changing any of these clears the AI scores. Only key names are checked, never values.
const RESCORE_KEYS = ["likes", "dislikes", "interests", "baseUrl", "apiKey", "model"];
const RECHECK_KEYS = ["interests", "baseUrl", "apiKey", "model"];

let settings: Settings = {
  likes: [],
  dislikes: [],
};

const ratings = createRatings(
  (videos) =>
    chrome.runtime.sendMessage<RateRequest, RateReply>({
      type: "rateVideos",
      videos,
    }),
  queueScan,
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

async function loadSettings(): Promise<void> {
  settings = await chrome.storage.local.get<Settings>({
    likes: [],
    dislikes: [],
  });
}

function nearScreen(card: HTMLElement): boolean {
  const { top, bottom } = card.getBoundingClientRect();
  return bottom > 0 && top < innerHeight + AHEAD_PX; // hidden cards have bottom 0
}

function scan(): void {
  const useAi = AI_PAGES.includes(location.pathname);
  const found: [HTMLElement, Video | null][] = [];

  // Read every position first, then draw, so the browser lays out the page once.
  for (const card of document.querySelectorAll<HTMLElement>(CARDS)) {
    const video = readVideo(card);
    if (video && useAi && nearScreen(card)) {
      ratings.want(video);
    }
    found.push([card, video]);
  }

  for (const [card, video] of found) {
    if (video) {
      drawBadge(
        card,
        video.id,
        () => localScore(video.title, settings.likes, settings.dislikes),
        useAi ? ratings.get(video.id) : undefined,
        checks.get(video.id),
      );
    } else {
      card.querySelector(`.${BADGE}`)?.remove();
    }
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

chrome.storage.onChanged.addListener(async (changes) => {
  if (!RESCORE_KEYS.some((key) => key in changes)) {
    return;
  }
  await loadSettings();
  ratings.reset();
  if (RECHECK_KEYS.some((key) => key in changes)) {
    checks.reset();
  }
  document.querySelectorAll(`.${BADGE}`).forEach((badge) => badge.remove());
  scan();
});

readAsReader().then((isReader) => {
  if (!isReader) {
    start();
  }
});
