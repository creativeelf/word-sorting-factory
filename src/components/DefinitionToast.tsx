import type { FallingWord } from "../game/types";

interface Props {
  resolved: FallingWord | null;
}

const OUTCOME_LABEL: Record<string, string> = {
  correct: "Correct!",
  wrong: "Not quite",
  missed: "Missed it",
};

export default function DefinitionToast({ resolved }: Props) {
  if (!resolved) return null;

  return (
    <div
      key={resolved.instanceId}
      className={`def-toast def-${resolved.outcome}`}
    >
      <div className="def-toast-tag">{OUTCOME_LABEL[resolved.outcome ?? "missed"]}</div>
      <div className="def-toast-word">{resolved.word.text}</div>
      <div className="def-toast-def">{resolved.word.definition}</div>
    </div>
  );
}
