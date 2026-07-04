import type { LevelConfig } from "./types";

const CONNOTATION_BINS: LevelConfig["bins"] = [
  { key: "positive", label: "Positive" },
  { key: "neutral", label: "Neutral" },
  { key: "negative", label: "Negative" },
];

const PART_OF_SPEECH_BINS: LevelConfig["bins"] = [
  { key: "noun", label: "Noun" },
  { key: "verb", label: "Verb" },
  { key: "adjective", label: "Adjective" },
];

export const LEVELS: LevelConfig[] = [
  { level: 1, mode: "connotation", bins: CONNOTATION_BINS, fallDurationMs: 13000, spawnIntervalMs: 4400, wordsToClear: 8 },
  { level: 2, mode: "connotation", bins: CONNOTATION_BINS, fallDurationMs: 11600, spawnIntervalMs: 4000, wordsToClear: 10 },
  { level: 3, mode: "connotation", bins: CONNOTATION_BINS, fallDurationMs: 10400, spawnIntervalMs: 3600, wordsToClear: 12 },
  { level: 4, mode: "partOfSpeech", bins: PART_OF_SPEECH_BINS, fallDurationMs: 10400, spawnIntervalMs: 3600, wordsToClear: 10 },
  { level: 5, mode: "partOfSpeech", bins: PART_OF_SPEECH_BINS, fallDurationMs: 9400, spawnIntervalMs: 3200, wordsToClear: 12 },
  { level: 6, mode: "partOfSpeech", bins: PART_OF_SPEECH_BINS, fallDurationMs: 8400, spawnIntervalMs: 2800, wordsToClear: 14 },
];

export function getLevelConfig(level: number): LevelConfig {
  return LEVELS[Math.min(level - 1, LEVELS.length - 1)];
}
