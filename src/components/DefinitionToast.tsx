import type { FallingWord } from "../game/types";

interface Props {
  resolved: FallingWord | null;
}

export default function DefinitionToast({ resolved }: Props) {
  // Wrong/missed words get the blocking PauseModal instead; this toast is
  // only for the lightweight, non-blocking "correct" acknowledgement.
  if (!resolved || resolved.outcome !== "correct") return null;

  return (
    <div key={resolved.instanceId} className="def-toast def-correct">
      <div className="def-toast-tag">Correct!</div>
      <div className="def-toast-word">{resolved.word.text}</div>
      <div className="def-toast-def">{resolved.word.definition}</div>
    </div>
  );
}
