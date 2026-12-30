type ForgeStepProps = { step: string; children: React.ReactNode };

export function ForgeStep({ step, children }: ForgeStepProps) {
  return (
    <li className="border-l border-border pl-4 [overflow-wrap:anywhere]">
      <span className="text-xs text-text-secondary">{step}</span>
      <div className="mt-1 text-text-primary">{children}</div>
    </li>
  );
}
