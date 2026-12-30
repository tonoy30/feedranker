import type { Rating } from "../shared/llm.ts";
import type { Check } from "./ratings.ts";

export const BADGE = "ranker-badge";

const GRAY = "#606060";
const CLICK_TIP = "Click to check the transcript.";

function scoreColor(score: number): string {
  if (score >= 7) return "#137333"; // green
  if (score >= 4) return "#b06000"; // amber
  return "#c30027"; // red
}

type View = { text: string; color: string; tip: string };

export type BadgeState = {
  localScore: () => number; // only called when the bubble is redrawn
  rating?: Rating;
  check?: Check;
  trusted?: boolean;
};

// A transcript check wins over a trusted channel, then the title-only score, then the local guess.
function badgeView({ localScore, rating, check, trusted }: BadgeState): View {
  if (check?.status === "waiting" || check?.status === "checking") {
    return {
      text: "…",
      color: GRAY,
      tip:
        check.status === "checking"
          ? "Checking the transcript…"
          : "Waiting for another transcript check to finish…",
    };
  }
  if (check?.status === "done") {
    const { score, reason, interest, delivers, substance } = check.rating;
    const mark = delivers >= 7 ? "✓ " : delivers < 4 ? "✗ " : "";
    return {
      text: `${mark}${score}`,
      color: scoreColor(score),
      tip: `${reason}\nInterest ${interest} · Delivers ${delivers} · Substance ${substance}`,
    };
  }

  const failed =
    check?.status === "failed"
      ? `Transcript check failed: ${check.error}\n`
      : "";
  if (trusted) {
    return {
      text: "★",
      color: scoreColor(10),
      tip: `Trusted channel, not scored.\n${failed}${CLICK_TIP}`,
    };
  }
  if (rating) {
    return {
      text: String(rating.score),
      color: scoreColor(rating.score),
      tip: `${rating.reason}\n${failed}${CLICK_TIP}`,
    };
  }
  return {
    text: `~${localScore()}`,
    color: GRAY,
    tip: `Keyword guess.\n${failed}${CLICK_TIP}`,
  };
}

export function drawBadge(
  card: HTMLElement,
  videoId: string,
  state: BadgeState,
): void {
  let badge = card.querySelector<HTMLElement>(`.${BADGE}`);
  const { rating, check, trusted } = state;
  const shown = `${trusted ? "trusted" : (rating?.score ?? "local")} ${JSON.stringify(check ?? null)}`;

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
      white-space: nowrap;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
      cursor: pointer;
    `;
    card.style.position = "relative";
    card.append(badge);
  }
  badge.dataset.videoId = videoId;
  badge.dataset.shown = shown;

  const view = badgeView(state);
  badge.textContent = view.text;
  badge.title = view.tip;
  badge.style.background = view.color;
}
