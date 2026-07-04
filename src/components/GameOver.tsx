import { loadHighScore } from "../game/storage";

interface Props {
  status: "gameover" | "victory";
  score: number;
  onRestart: () => void;
  onMenu: () => void;
}

export default function GameOver({ status, score, onRestart, onMenu }: Props) {
  const highScore = loadHighScore();
  const isVictory = status === "victory";

  return (
    <div className="screen gameover-screen">
      <h2 className="title">{isVictory ? "Shift Complete!" : "Fuses Blown"}</h2>
      <p className="subtitle">
        {isVictory
          ? "You sorted every line on the belt today."
          : "The factory floor is a mess. Try again?"}
      </p>
      <div className="score-card">
        <div>Score: {score}</div>
        <div>Best: {highScore}</div>
      </div>
      <button className="btn btn-primary" onClick={onRestart}>
        Retry
      </button>
      <button className="btn btn-secondary" onClick={onMenu}>
        Main Menu
      </button>
    </div>
  );
}
