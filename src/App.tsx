import { useState } from "react";
import StartMenu from "./components/StartMenu";
import GameScreen from "./components/GameScreen";
import GameOver from "./components/GameOver";
import MasteryBinder from "./components/MasteryBinder";
import "./index.css";

type Screen = "menu" | "playing" | "gameover" | "victory" | "binder";

function App() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [lastScore, setLastScore] = useState(0);
  const [playKey, setPlayKey] = useState(0);

  const startGame = () => {
    setPlayKey((k) => k + 1);
    setScreen("playing");
  };

  return (
    <div className="app-root">
      {screen === "menu" && (
        <StartMenu onStart={startGame} onOpenBinder={() => setScreen("binder")} />
      )}
      {screen === "playing" && (
        <GameScreen
          key={playKey}
          onGameEnd={(status, score) => {
            setLastScore(score);
            setScreen(status);
          }}
        />
      )}
      {(screen === "gameover" || screen === "victory") && (
        <GameOver
          status={screen}
          score={lastScore}
          onRestart={startGame}
          onMenu={() => setScreen("menu")}
        />
      )}
      {screen === "binder" && <MasteryBinder onBack={() => setScreen("menu")} />}
    </div>
  );
}

export default App;
