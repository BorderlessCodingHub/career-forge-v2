import type { ReactNode } from "react";

type PageHeadingProps = {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/** The top of a studio screen: where she is, the title, and what she can do. */
export function PageHeading({ eyebrow, title, lead, actions, className = "mb-8" }: PageHeadingProps) {
  return (
    <header className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-5 ${className}`}>
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? <p className="studio-tag">{eyebrow}</p> : null}
        <h1 className="mt-3 text-[clamp(2.25rem,4.2vw,3.75rem)] text-text-primary [overflow-wrap:anywhere]">
          {title}
        </h1>
        {lead ? <p className="mt-4 text-base leading-7 text-text-secondary">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
