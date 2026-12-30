import { BADGE, drawBadge } from "./badge.ts";
import type { RateReply, RateRequest } from "./messages.ts";
import { createRatings } from "./ratings.ts";
import { localScore } from "./score.ts";
import { CARDS, readVideo, type Video } from "./youtube.ts";

type Settings = {
  likes: string[];
  dislikes: string[];
};

const AI_PAGES = ["/", "/feed/subscriptions"];
const AHEAD_PX = 1000; // also rate cards this far below the screen
// Changing any of these clears the AI scores. Only key names are checked, never values.
const RESCORE_KEYS = ["likes", "dislikes", "interests", "baseUrl", "apiKey", "model"];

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
}

chrome.storage.onChanged.addListener(async (changes) => {
  if (!RESCORE_KEYS.some((key) => key in changes)) {
    return;
  }
  await loadSettings();
  ratings.reset();
  document.querySelectorAll(`.${BADGE}`).forEach((badge) => badge.remove());
  scan();
});

start();
