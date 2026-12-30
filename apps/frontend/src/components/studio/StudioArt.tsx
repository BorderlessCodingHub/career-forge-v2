import { useId, useMemo } from "react";

import { drawMachine, machineOf } from "@/lib/studio-art";

type StudioArtProps = {
  goalId?: string | null;
  /** How many of the four parts are lit. */
  value?: number;
  /** The machine closed, for small places. */
  compact?: boolean;
  className?: string;
};

/** The machine of a specialization. Decoration: the text beside it says the same. */
export function StudioArt({ goalId, value = 2, compact = false, className = "" }: StudioArtProps) {
  const id = `art${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const lit = Math.min(4, Math.max(1, Math.round(value)));
  const drawing = useMemo(
    () => ({ __html: drawMachine(machineOf(goalId), id, lit, compact) }),
    [goalId, id, lit, compact],
  );
  return (
    <svg
      viewBox="0 0 640 480"
      fill="none"
      strokeLinejoin="round"
      aria-hidden
      className={`studio-art ${className}`.trim()}
      dangerouslySetInnerHTML={drawing}
    />
  );
}
