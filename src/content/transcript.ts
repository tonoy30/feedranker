const SEGMENTS = "transcript-segment-view-model, ytd-transcript-segment-renderer";
const SHOW_BUTTON = "ytd-video-description-transcript-section-renderer button";
const EXPAND = "ytd-text-inline-expander #expand";
const TIMEOUT_MS = 25_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Opens the transcript on this watch page and reads it. Runs in a tab that background.ts opened,
// not in a hidden frame: Brave crashes the tab that holds a hidden YouTube frame.
export async function readTranscript(): Promise<string> {
  const end = Date.now() + TIMEOUT_MS;
  let clicked = false;
  let lastCount = 0;

  while (Date.now() < end) {
    await wait(300);

    document.querySelectorAll("video").forEach((video) => {
      video.muted = true;
      video.pause();
    });

    // Done when lines have appeared and the number has stopped growing
    const segments = document.querySelectorAll(SEGMENTS);
    if (segments.length > 0 && segments.length === lastCount) {
      return joinSegments(segments);
    }
    lastCount = segments.length;

    if (!clicked) {
      const button = document.querySelector<HTMLElement>(SHOW_BUTTON);
      if (button) {
        button.click();
        clicked = true;
      } else {
        document.querySelector<HTMLElement>(EXPAND)?.click();
      }
    }
  }
  throw new Error(
    clicked
      ? "The transcript did not load."
      : "No transcript found for this video.",
  );
}

function joinSegments(segments: NodeListOf<Element>): string {
  return [...segments]
    .map((segment) => segment.querySelector('[role="text"], .segment-text')?.textContent?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

// Long videos are sampled evenly, so the ending is included.
export function shorten(text: string, max = 30_000, parts = 6): string {
  if (text.length <= max) return text;
  const size = Math.floor(max / parts);
  const step = (text.length - size) / (parts - 1);
  return Array.from({ length: parts }, (_, i) => {
    const start = Math.round(i * step);
    return text.slice(start, start + size);
  }).join(" [...] ");
}
