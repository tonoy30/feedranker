import type { Rating } from "./llm.ts";

export const BADGE = "ranker-badge";

function scoreColor(score: number): string {
  if (score >= 7) return "#137333"; // green
  if (score >= 4) return "#b06000"; // amber
  return "#c30027"; // red
}

export function drawBadge(
  card: HTMLElement,
  videoId: string,
  localScore: () => number,
  rating?: Rating,
): void {
  let badge = card.querySelector<HTMLElement>(`.${BADGE}`);
  const shown = rating ? String(rating.score) : "local";

  // Skip unchanged bubbles, so our own edits don't keep the MutationObserver busy.
  if (badge?.dataset.videoId === videoId && badge.dataset.shown === shown) {
    return;
  }

  if (!badge) {
    badge = document.createElement("div");
    badge.className = BADGE;
    badge.style.cssText = `
      position: absolute;
      top: -8px;
      left: -8px;
      z-index: 10;
      box-sizing: border-box;
      min-width: 32px;
      height: 24px;
      padding: 0 7px;
      border-radius: 12px;
      color: #fff;
      font: 700 12px/24px Roboto, Arial, sans-serif;
      text-align: center;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
    `;
    card.style.position = "relative";
    card.append(badge);
  }
  badge.dataset.videoId = videoId;
  badge.dataset.shown = shown;

  if (rating) {
    badge.textContent = String(rating.score);
    badge.title = rating.reason;
    badge.style.background = scoreColor(rating.score);
    badge.style.pointerEvents = "auto"; // so the tooltip shows on hover
    badge.style.cursor = "help";
  } else {
    badge.textContent = `~${localScore()}`;
    badge.removeAttribute("title");
    badge.style.background = "#606060";
    badge.style.pointerEvents = "none";
  }
}
