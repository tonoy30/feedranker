export const BADGE = "ranker-badge";

export function drawBadge(
  card: HTMLElement,
  videoId: string,
  score: () => number,
): void {
  let badge = card.querySelector<HTMLElement>(`.${BADGE}`);

  if (badge?.dataset.videoId === videoId) {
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
      background: #c30027;
      color: #fff;
      font: 700 12px/24px Roboto, Arial, sans-serif;
      text-align: center;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
      pointer-events: none;
    `;
    card.style.position = "relative";
    card.append(badge);
  }
  badge.dataset.videoId = videoId;
  badge.textContent = `${score()}`;
}
