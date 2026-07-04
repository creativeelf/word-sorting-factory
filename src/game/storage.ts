import type { WordStats } from "./types";

const STATS_KEY = "sf_word_stats_v1";
const HIGH_SCORE_KEY = "sf_high_score_v1";

const MASTERY_THRESHOLD = 3;

export function loadWordStats(): WordStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? (JSON.parse(raw) as WordStats) : {};
  } catch {
    return {};
  }
}

export function saveWordStats(stats: WordStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // storage unavailable; ignore
  }
}

export function recordOutcome(
  stats: WordStats,
  wordId: string,
  correct: boolean,
): WordStats {
  const prev = stats[wordId] ?? { correctCount: 0, missCount: 0, mastered: false };
  const next = correct
    ? { ...prev, correctCount: prev.correctCount + 1 }
    : { ...prev, missCount: prev.missCount + 1 };
  next.mastered = next.correctCount >= MASTERY_THRESHOLD;
  const updated = { ...stats, [wordId]: next };
  saveWordStats(updated);
  return updated;
}

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    return raw ? Number(raw) : 0;
  } catch {
    return 0;
  }
}

export function saveHighScoreIfBetter(score: number): number {
  const current = loadHighScore();
  if (score > current) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(score));
    } catch {
      // ignore
    }
    return score;
  }
  return current;
}
