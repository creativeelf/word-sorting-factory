import type { Connotation, PartOfSpeech, SATWord } from "../data/words";

export type RoundMode = "connotation" | "partOfSpeech";

export type SwipeDirection = "left" | "down" | "right";

export interface BinDef {
  key: Connotation | PartOfSpeech;
  label: string;
}

export interface LevelConfig {
  level: number;
  mode: RoundMode;
  bins: [BinDef, BinDef, BinDef]; // left, down/center, right
  fallDurationMs: number; // time for a word to fall from top to bin line
  spawnIntervalMs: number; // time between spawns
  wordsToClear: number; // correct sorts needed to advance
}

export interface FallingWord {
  instanceId: string;
  word: SATWord;
  lane: number; // 0, 1, 2 -> maps to x position
  spawnedAt: number; // performance.now() timestamp
  resolved: boolean;
  outcome?: "correct" | "wrong" | "missed";
  resolvedAt?: number;
}

export interface WordStat {
  correctCount: number;
  missCount: number;
  mastered: boolean;
}

export type WordStats = Record<string, WordStat>;

export interface GameSnapshot {
  score: number;
  combo: number;
  multiplier: number;
  lives: number;
  level: number;
  mode: RoundMode;
  bins: [BinDef, BinDef, BinDef];
  progress: number; // correct sorts this level
  wordsToClear: number;
  words: FallingWord[];
  status: "playing" | "gameover" | "victory";
  flashBin: number | null; // index of bin to flash, or null
  flashKind: "correct" | "wrong" | null;
  lastResolved: FallingWord | null;
  paused: boolean;
  speedMultiplier: number;
}
