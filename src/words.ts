import { TOPICS, type Choice } from "./topics.ts";

export function splitWords(text: string): string[] {
  return text
    .split(",")
    .map((word) => word.trim())
    .filter(Boolean);
}

export function buildWordLists(
  choices: Record<string, Choice>,
  moreLikes: string,
  moreDislikes: string,
): { likes: string[]; dislikes: string[] } {
  const likes = splitWords(moreLikes);
  const dislikes = splitWords(moreDislikes);
  for (const [name, choice] of Object.entries(choices)) {
    const words = TOPICS[name] ?? [];
    if (choice === "like") likes.push(...words);
    if (choice === "dislike") dislikes.push(...words);
  }
  return { likes, dislikes };
}
