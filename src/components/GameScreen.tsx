import { useEffect, useRef, useState } from "react";
import { GameEngine } from "../game/engine";
import { drawGame } from "../game/draw";
import type { GameSnapshot, SwipeDirection, WordStats } from "../game/types";
import { loadSpeedMultiplier, loadWordStats, saveWordStats } from "../game/storage";
import HUD from "./HUD";
import DefinitionToast from "./DefinitionToast";
import PauseModal from "./PauseModal";

const SWIPE_THRESHOLD = 28;

interface Props {
  onGameEnd: (status: "gameover" | "victory", score: number) => void;
}

export default function GameScreen({ onGameEnd }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const statsRef = useRef<WordStats>(loadWordStats());
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const endedRef = useRef(false);

  if (!engineRef.current) {
    engineRef.current = new GameEngine(
      statsRef.current,
      (stats) => {
        statsRef.current = stats;
        saveWordStats(stats);
      },
      loadSpeedMultiplier(),
    );
  }

  useEffect(() => {
    const engine = engineRef.current!;
    const canvas = canvasRef.current!;
    const container = containerRef.current!;
    const ctx = canvas.getContext("2d")!;

    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = container.clientWidth;
      height = container.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let lastSnapKey = "";

    const frame = (rawNow: number) => {
      engine.tick(rawNow);
      const renderClock = engine.getRenderClock(rawNow);
      drawGame(ctx, width, height, renderClock, engine.getSnapshot(), renderClock / 12);

      const snap = engine.getSnapshot();
      const key = `${snap.score}|${snap.combo}|${snap.lives}|${snap.level}|${snap.progress}|${snap.status}|${snap.flashBin}|${snap.flashKind}|${snap.lastResolved?.instanceId}|${snap.paused}`;
      if (key !== lastSnapKey) {
        lastSnapKey = key;
        setSnapshot(snap);
        if (snap.status !== "playing" && !endedRef.current && !snap.paused) {
          endedRef.current = true;
          onGameEnd(snap.status, snap.score);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") engineRef.current?.swipe("left");
      else if (e.key === "ArrowRight") engineRef.current?.swipe("right");
      else if (e.key === "ArrowDown") engineRef.current?.swipe("down");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const el = containerRef.current!;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const onPointerDown = (e: PointerEvent) => {
      tracking = true;
      startX = e.clientX;
      startY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      let direction: SwipeDirection | null = null;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) > SWIPE_THRESHOLD) direction = dx > 0 ? "right" : "left";
      } else {
        if (dy > SWIPE_THRESHOLD) direction = "down";
      }
      if (direction) engineRef.current?.swipe(direction);
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointerup", onPointerUp);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <div className="game-screen" ref={containerRef}>
      <canvas ref={canvasRef} className="game-canvas" />
      {snapshot && <HUD snapshot={snapshot} />}
      {snapshot && !snapshot.paused && <DefinitionToast resolved={snapshot.lastResolved} />}
      {snapshot && snapshot.paused && (
        <PauseModal
          resolved={snapshot.lastResolved}
          onResume={() => engineRef.current?.resume()}
        />
      )}
    </div>
  );
}
