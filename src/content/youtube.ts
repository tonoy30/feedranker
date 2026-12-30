import type { Video } from "../shared/llm.ts";

export type { Video };

export const CARDS = [
  "ytd-rich-item-renderer", // home and subscriptions
  "ytd-watch-flexy yt-lockup-view-model", // beside a playing video
  "ytd-video-renderer", // search results
  "ytd-search yt-lockup-view-model", // search results, newer card style
].join(", ");

const AD = "ytd-ad-slot-renderer";

/** Video id from a watch link, or null for playlists/mixes (unless allowed). */
export function videoId(href: string, allowList: boolean): string | null {
  const url = new URL(href);
  if (url.searchParams.has("list") && !allowList) {
    return null; // playlist or mix
  }
  return url.searchParams.get("v");
}

export function readVideo(card: HTMLElement): Video | null {
  // skip ads
  if (card.querySelector(AD) || card.closest(AD)) {
    return null;
  }

  const link = card.querySelector<HTMLAnchorElement>(`a[href*="/watch?v="]`);
  if (!link) {
    return null;
  }

  const id = videoId(link.href, card.matches("ytd-video-renderer"));
  const title = card.querySelector("h3")?.textContent?.trim();

  return id && title ? { id, title } : null;
}

export type Channel = {
  handle: string; // "@fireship", lowercased; "" if the card has no handle link
  name: string; // "fireship", lowercased
};

// shortcut: YouTube's channel markup differs by card type; update these selectors if names go missing.
export function readChannel(card: HTMLElement): Channel | null {
  const links = [
    ...card.querySelectorAll<HTMLAnchorElement>(
      'a[href^="/@"], a[href^="/channel/"]',
    ),
  ];
  const href = links.map((link) => link.getAttribute("href") ?? "").find((h) => h.startsWith("/@"));
  const handle = href ? decodeURIComponent(href.slice(1).split(/[/?#]/)[0]!) : "";
  const name =
    links.map((link) => link.textContent?.trim() ?? "").find(Boolean) ??
    card.querySelector("ytd-channel-name #text")?.textContent?.trim() ??
    "";
  return handle || name
    ? { handle: handle.toLowerCase(), name: name.toLowerCase() }
    : null;
}
