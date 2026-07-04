import type { GameSnapshot } from "../game/types";

interface Props {
  snapshot: GameSnapshot;
}

export default function HUD({ snapshot }: Props) {
  return (
    <div className="hud">
      <div className="hud-row">
        <div className="hud-lives">
          {Array.from({ length: 3 }).map((_, i) => (
            <span
              key={i}
              className={`fuse ${i < snapshot.lives ? "fuse-on" : "fuse-off"}`}
            >
              ⚡
            </span>
          ))}
        </div>
        <div className="hud-level">Level {snapshot.level}</div>
        <div className="hud-score">
          {snapshot.score}
          {snapshot.combo >= 3 && (
            <span className="hud-combo"> x{snapshot.multiplier.toFixed(1)}</span>
          )}
        </div>
      </div>
      <div className="hud-progress-track">
        <div
          className="hud-progress-fill"
          style={{
            width: `${Math.min(
              (snapshot.progress / snapshot.wordsToClear) * 100,
              100,
            )}%`,
          }}
        />
      </div>
    </div>
  );
}
