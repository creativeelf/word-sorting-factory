import type { FallingWord } from "../game/types";

interface Props {
  resolved: FallingWord | null;
  onResume: () => void;
}

const OUTCOME_LABEL: Record<string, string> = {
  wrong: "Not quite",
  missed: "Missed it",
  correct: "Correct!",
};

export default function PauseModal({ resolved, onResume }: Props) {
  if (!resolved) return null;
  const outcome = resolved.outcome ?? "wrong";

  return (
    <div className="pause-overlay">
      <div className={`pause-card def-${outcome}`}>
        <div className="pause-tag">{OUTCOME_LABEL[outcome]}</div>
        <div className="pause-word">{resolved.word.text}</div>
        <div className="pause-def">{resolved.word.definition}</div>
        <button className="btn btn-primary pause-resume" onClick={onResume}>
          Resume
        </button>
      </div>
    </div>
  );
}
