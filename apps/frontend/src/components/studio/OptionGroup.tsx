type OptionGroupProps = {
  /** The id of the text that names the choice. */
  labelledBy: string;
  options: number[];
  value: number;
  onChange: (value: number) => void;
};

/** A few numbers, one of them on. */
export function OptionGroup({ labelledBy, options, value, onChange }: OptionGroupProps) {
  return (
    <div className="st-options" role="group" aria-labelledby={labelledBy}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}
