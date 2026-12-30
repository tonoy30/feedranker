function hasWord(title: string, word: string): boolean {
  const safe = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${safe}(?![\\p{L}\\p{N}])`, "iu").test(
    title,
  );
}

export function localScore(
  title: string,
  likes: string[],
  dislikes: string[],
): number {
  const hits = (words: string[]) =>
    words.filter((word) => hasWord(title, word)).length;
  const score = 5 + hits(likes) * 2 - hits(dislikes) * 3;
  return Math.max(0, Math.min(10, score));
}
