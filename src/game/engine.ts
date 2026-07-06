import { WORDS, type SATWord } from "../data/words";
import { getLevelConfig, LEVELS } from "./rounds";
import { recordOutcome, saveHighScoreIfBetter } from "./storage";
import type {
  FallingWord,
  GameSnapshot,
  SwipeDirection,
  WordStats,
} from "./types";

const STARTING_LIVES = 3;
const RESOLVE_ANIM_MS = 380;
const FLASH_MS = 350;

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `fw${idCounter}`;
}

function pickWeightedWord(
  stats: WordStats,
  sessionMissed: Set<string>,
): SATWord {
  const weights = WORDS.map((w) => {
    let weight = 1;
    if (sessionMissed.has(w.id)) weight += 3;
    const stat = stats[w.id];
    if (stat) {
      if (stat.missCount > stat.correctCount) weight += 1;
      if (stat.mastered) weight *= 0.5;
    }
    return weight;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < WORDS.length; i++) {
    r -= weights[i];
    if (r <= 0) return WORDS[i];
  }
  return WORDS[WORDS.length - 1];
}

export class GameEngine {
  private score = 0;
  private combo = 0;
  private lives = STARTING_LIVES;
  private level = 1;
  private progress = 0;
  private words: FallingWord[] = [];
  private lastSpawnAt = 0;
  private status: GameSnapshot["status"] = "playing";
  private flashBin: number | null = null;
  private flashKind: "correct" | "wrong" | null = null;
  private flashUntil = 0;
  private lastResolved: FallingWord | null = null;
  private sessionMissed = new Set<string>();
  private stats: WordStats;
  private onStatsChange: (stats: WordStats) => void;
  private speedMultiplier: number;

  // Effective-time bookkeeping so a paused stretch (reading a definition)
  // never counts against words still falling on the belt.
  private paused = false;
  private pendingGameOver = false;
  private pauseStartedAt: number | null = null;
  private totalPauseMs = 0;

  constructor(
    initialStats: WordStats,
    onStatsChange: (stats: WordStats) => void,
    speedMultiplier = 1,
  ) {
    this.stats = initialStats;
    this.onStatsChange = onStatsChange;
    this.speedMultiplier = speedMultiplier;
  }

  private get config() {
    return getLevelConfig(this.level);
  }

  private get fallDurationMs(): number {
    return this.config.fallDurationMs / this.speedMultiplier;
  }

  private effectiveNow(now: number): number {
    if (this.pauseStartedAt !== null) return this.pauseStartedAt - this.totalPauseMs;
    return now - this.totalPauseMs;
  }

  getSnapshot(): GameSnapshot {
    const cfg = this.config;
    return {
      score: this.score,
      combo: this.combo,
      multiplier: this.currentMultiplier(),
      lives: this.lives,
      level: this.level,
      mode: cfg.mode,
      bins: cfg.bins,
      progress: this.progress,
      wordsToClear: cfg.wordsToClear,
      words: this.words,
      status: this.status,
      flashBin: this.flashBin,
      flashKind: this.flashKind,
      lastResolved: this.lastResolved,
      paused: this.paused,
      speedMultiplier: this.speedMultiplier,
    };
  }

  private currentMultiplier(): number {
    return Math.min(1 + Math.floor(this.combo / 5) * 0.5, 3);
  }

  tick(rawNow: number): void {
    if (this.status !== "playing" || this.paused) return;
    const now = this.effectiveNow(rawNow);
    const cfg = this.config;

    if (now - this.lastSpawnAt >= cfg.spawnIntervalMs) {
      this.spawn(now);
      this.lastSpawnAt = now;
    }

    for (const fw of this.words) {
      if (fw.resolved) continue;
      const elapsed = now - fw.spawnedAt;
      if (elapsed >= this.fallDurationMs) {
        this.resolveWord(fw, "missed", now);
      }
    }

    this.words = this.words.filter((fw) => {
      if (!fw.resolved || fw.resolvedAt === undefined) return true;
      return now - fw.resolvedAt < RESOLVE_ANIM_MS;
    });

    if (this.flashBin !== null && now >= this.flashUntil) {
      this.flashBin = null;
      this.flashKind = null;
    }
  }

  // The time reference draw() should render against: frozen at the moment
  // of pausing so falling words don't visually jump while a modal is up.
  getRenderClock(rawNow: number): number {
    return this.effectiveNow(rawNow);
  }

  private spawn(now: number): void {
    const word = pickWeightedWord(this.stats, this.sessionMissed);
    const lane = Math.floor(Math.random() * 3);
    this.words.push({
      instanceId: nextId(),
      word,
      lane,
      spawnedAt: now,
      resolved: false,
    });
  }

  private frontmostWord(): FallingWord | undefined {
    let best: FallingWord | undefined;
    let bestElapsed = -Infinity;
    for (const fw of this.words) {
      if (fw.resolved) continue;
      const elapsed = performance.now() - fw.spawnedAt;
      if (elapsed > bestElapsed) {
        bestElapsed = elapsed;
        best = fw;
      }
    }
    return best;
  }

  swipe(direction: SwipeDirection): void {
    if (this.status !== "playing" || this.paused) return;
    const fw = this.frontmostWord();
    if (!fw) return;
    const binIndex = direction === "left" ? 0 : direction === "down" ? 1 : 2;
    const cfg = this.config;
    const targetKey = cfg.bins[binIndex].key;
    const wordKey =
      cfg.mode === "connotation" ? fw.word.connotation : fw.word.partOfSpeech;
    const correct = wordKey === targetKey;
    const now = this.effectiveNow(performance.now());
    this.flashBin = binIndex;
    this.flashKind = correct ? "correct" : "wrong";
    this.flashUntil = now + FLASH_MS;
    this.resolveWord(fw, correct ? "correct" : "wrong", now);
  }

  // Called by the UI when the player dismisses the post-mistake definition modal.
  resume(): void {
    if (!this.paused || this.pauseStartedAt === null) return;
    this.totalPauseMs += performance.now() - this.pauseStartedAt;
    this.pauseStartedAt = null;
    this.paused = false;
    if (this.pendingGameOver) {
      this.pendingGameOver = false;
      this.endGame("gameover");
    }
  }

  private resolveWord(
    fw: FallingWord,
    outcome: "correct" | "wrong" | "missed",
    now: number,
  ): void {
    fw.resolved = true;
    fw.outcome = outcome;
    fw.resolvedAt = now;
    this.lastResolved = fw;

    const isCorrect = outcome === "correct";
    this.stats = recordOutcome(this.stats, fw.word.id, isCorrect);
    this.onStatsChange(this.stats);

    if (isCorrect) {
      this.sessionMissed.delete(fw.word.id);
      this.combo += 1;
      this.score += Math.round(10 * this.currentMultiplier());
      this.progress += 1;
      if (this.progress >= this.config.wordsToClear) {
        this.advanceLevel();
      }
    } else {
      this.sessionMissed.add(fw.word.id);
      this.combo = 0;
      this.lives -= 1;
      this.paused = true;
      this.pauseStartedAt = performance.now();
      if (this.lives <= 0) {
        this.pendingGameOver = true;
      }
    }
  }

  private advanceLevel(): void {
    if (this.level >= LEVELS.length) {
      this.endGame("victory");
      return;
    }
    this.level += 1;
    this.progress = 0;
  }

  private endGame(status: "gameover" | "victory"): void {
    this.status = status;
    saveHighScoreIfBetter(this.score);
  }
}
