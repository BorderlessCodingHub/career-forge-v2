type DialProps = { value: number; label: string; onTurn: () => void };

/** The four positions as a dial. The buttons beside it choose the same value. */
export function Dial({ value, label, onTurn }: DialProps) {
  const turn = (value - 1) * 90 - 135;
  return (
    <button type="button" className="st-dial" aria-label={label} onClick={onTurn}>
      <svg viewBox="0 0 110 110" aria-hidden>
        {Array.from({ length: 37 }, (_, mark) => (
          <path
            key={mark}
            transform={`rotate(${mark * 7.5 - 135} 55 55)`}
            d={`M55 3v${mark % 12 ? 5 : 9}`}
            stroke={mark <= (value - 1) * 12 ? "var(--accent-ink)" : "var(--text-2)"}
            strokeWidth={mark % 12 ? 1 : 2}
          />
        ))}
        <circle cx="55" cy="55" r="39" fill="var(--surface)" stroke="var(--border)" strokeWidth="3" />
        <circle cx="55" cy="55" r="36" fill="var(--surface-elevated)" />
        <path
          d="M55 19v9"
          transform={`rotate(${turn} 55 55)`}
          stroke="var(--accent-ink)"
          strokeWidth="3"
        />
      </svg>
      <strong>{String(value).padStart(2, "0")}</strong>
    </button>
  );
}
