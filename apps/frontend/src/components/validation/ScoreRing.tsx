import type { CSSProperties } from "react";

type ScoreRingProps = {
  score: number;
  caption: string;
  tone: "accent-ink" | "accent-mint" | "danger";
};

const TICKS = Array.from({ length: 50 }, (_, index) => index);
const ROUND = 2 * Math.PI * 88;

/** The dial of a grade. Fifty marks around it, one for every two points. */
export function ScoreRing({ score, caption, tone }: ScoreRingProps) {
  return (
    <div
      className="va-gauge"
      style={{ "--tone": `var(--${tone})` } as CSSProperties}
      data-testid="validation-score"
    >
      <svg viewBox="0 0 240 240" fill="none" aria-hidden>
        {TICKS.map((tick) => (
          <path
            key={tick}
            transform={`rotate(${tick * 7.2} 120 120)`}
            d={`M120 7v${tick % 5 ? 7 : 13}`}
            stroke={tick < score / 2 ? "var(--tone)" : "var(--border)"}
            strokeWidth={tick % 5 ? 2 : 3}
          />
        ))}
        <circle cx="120" cy="120" r="88" stroke="var(--border)" strokeWidth="6" />
        <circle
          cx="120"
          cy="120"
          r="88"
          stroke="var(--tone)"
          strokeDasharray={`${(score / 100) * ROUND} ${ROUND}`}
          strokeWidth="6"
          transform="rotate(-90 120 120)"
        />
      </svg>
      <div>
        <strong>{score}</strong>
        <span>{caption}</span>
      </div>
    </div>
  );
}
