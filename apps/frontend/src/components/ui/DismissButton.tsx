type DismissButtonProps = {
  label: string;
  onClick: () => void;
};

/** The ✕ that closes a drawer (design-tokens.md, Dismiss). */
export function DismissButton({ label, onClick }: DismissButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-medium text-red-400 transition-all duration-200 hover:bg-red-900/60 hover:text-red-300 focus-visible:bg-red-900/60 focus-visible:text-red-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-500/50 active:bg-red-800/60"
    >
      ✕
    </button>
  );
}
