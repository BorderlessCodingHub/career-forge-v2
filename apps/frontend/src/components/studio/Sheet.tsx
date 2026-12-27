import type { ReactNode } from "react";

/** The drafting sheet behind an illustration, with its four corner marks. */
export function Sheet({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`st-draft ${className}`.trim()}>
      {children}
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
