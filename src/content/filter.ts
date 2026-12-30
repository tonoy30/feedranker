import type { LowAction } from "../shared/settings.ts";
import type { Channel } from "./youtube.ts";

export type ChannelRule = "trusted" | "hidden" | null;
export type Look = "" | "dim" | "hide";

/** One channel per line or comma, lowercased: a name ("Fireship") or a handle ("@fireship"). */
export function parseChannels(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((line) => line.trim().toLowerCase())
    .filter(Boolean);
}

function matches(rules: string[], channel: Channel): boolean {
  return rules.some(
    (rule) =>
      rule === channel.name ||
      rule === channel.handle ||
      `@${rule}` === channel.handle,
  );
}

export function channelRule(
  channel: Channel | null,
  trusted: string[],
  hidden: string[],
): ChannelRule {
  if (!channel) return null;
  if (matches(hidden, channel)) return "hidden";
  if (matches(trusted, channel)) return "trusted";
  return null;
}

/** Hidden channels are always hidden; trusted ones are never dimmed. Only AI scores count. */
export function cardLook(
  rule: ChannelRule,
  score: number | undefined,
  lowAction: LowAction,
  lowScore: number,
): Look {
  if (rule === "hidden") return "hide";
  if (
    rule === "trusted" ||
    score === undefined ||
    lowAction === "off" ||
    score >= lowScore
  ) {
    return "";
  }
  return lowAction;
}
