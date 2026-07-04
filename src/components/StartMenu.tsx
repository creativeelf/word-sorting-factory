import { loadHighScore } from "../game/storage";

interface Props {
  onStart: () => void;
  onOpenBinder: () => void;
}

export default function StartMenu({ onStart, onOpenBinder }: Props) {
  const highScore = loadHighScore();

  return (
    <div className="screen menu-screen">
      <h1 className="title">
        Word Sorting
        <br />
        Factory
      </h1>
      <p className="subtitle">
        Sort SAT vocab on the conveyor before it hits the floor.
      </p>
      {highScore > 0 && <p className="high-score">High Score: {highScore}</p>}
      <button className="btn btn-primary" onClick={onStart}>
        Start Shift
      </button>
      <button className="btn btn-secondary" onClick={onOpenBinder}>
        Mastery Binder
      </button>
      <div className="controls-hint">
        <p>Swipe left / right / down to sort.</p>
        <p>Desktop: Arrow keys.</p>
      </div>
    </div>
  );
}
