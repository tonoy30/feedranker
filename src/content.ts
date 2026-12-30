import { BADGE, drawBadge } from "./badge.ts";
import { localScore } from "./score.ts";
import { CARDS, readVideo } from "./youtube.ts";

type Settings = {
  likes: string[];
  dislikes: string[];
};

let settings: Settings = {
  likes: [],
  dislikes: [],
};

async function loadSettings(): Promise<void> {
  settings = await chrome.storage.local.get<Settings>({
    likes: [],
    dislikes: [],
  });
}

function scan(): void {
  for (const card of document.querySelectorAll<HTMLElement>(CARDS)) {
    const video = readVideo(card);
    if (video) {
      drawBadge(card, video.id, () =>
        localScore(video.title, settings.likes, settings.dislikes),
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
}

chrome.storage.onChanged.addListener(async (changes) => {
  if (!changes.likes && !changes.dislikes) {
    return;
  }
  await loadSettings();
  document.querySelectorAll(`.${BADGE}`).forEach((badge) => badge.remove());
  scan();
});

start();
