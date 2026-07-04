import { WORDS } from "../data/words";
import { loadWordStats } from "../game/storage";

interface Props {
  onBack: () => void;
}

const SET_LABELS: Record<string, string> = {
  positive: "The Bright Set",
  negative: "The Sinister Set",
  neutral: "The Steady Set",
};

export default function MasteryBinder({ onBack }: Props) {
  const stats = loadWordStats();
  const groups: Record<string, typeof WORDS> = {
    positive: [],
    negative: [],
    neutral: [],
  };
  for (const w of WORDS) groups[w.connotation].push(w);

  const totalMastered = WORDS.filter((w) => stats[w.id]?.mastered).length;

  return (
    <div className="screen binder-screen">
      <h2 className="title">Mastery Binder</h2>
      <p className="subtitle">
        {totalMastered} / {WORDS.length} words mastered
      </p>
      <div className="binder-scroll">
        {(["positive", "neutral", "negative"] as const).map((key) => {
          const words = groups[key];
          const masteredInSet = words.filter((w) => stats[w.id]?.mastered).length;
          const complete = masteredInSet === words.length;
          return (
            <div key={key} className="binder-set">
              <div className="binder-set-header">
                <span>{SET_LABELS[key]}</span>
                <span className={complete ? "set-complete" : ""}>
                  {masteredInSet}/{words.length}
                  {complete ? " ✓" : ""}
                </span>
              </div>
              <div className="binder-grid">
                {words.map((w) => {
                  const stat = stats[w.id];
                  const mastered = !!stat?.mastered;
                  const progress = Math.min(stat?.correctCount ?? 0, 3);
                  return (
                    <div
                      key={w.id}
                      className={`binder-card ${mastered ? "mastered" : ""}`}
                    >
                      <div className="binder-card-word">{w.text}</div>
                      {mastered ? (
                        <div className="binder-card-def">{w.definition}</div>
                      ) : (
                        <div className="binder-card-locked">
                          {"●".repeat(progress)}
                          {"○".repeat(3 - progress)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <button className="btn btn-secondary" onClick={onBack}>
        Back
      </button>
    </div>
  );
}
