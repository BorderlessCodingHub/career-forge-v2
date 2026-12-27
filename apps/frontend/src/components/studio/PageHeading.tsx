import type { ReactNode } from "react";

type PageHeadingProps = {
  /** The way back, above everything else. */
  back?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
};

/** The top of a studio screen: where she is, the title, and what she can do. */
export function PageHeading({ back, eyebrow, title, lead, actions }: PageHeadingProps) {
  return (
    <header className="st-between st-heading">
      <div className="min-w-0">
        {back}
        {eyebrow ? <p className="studio-tag">{eyebrow}</p> : null}
        <h1 className="st-title">{title}</h1>
        {lead ? <p className="st-copy mt-3">{lead}</p> : null}
      </div>
      {actions ? <div className="st-row">{actions}</div> : null}
    </header>
  );
}
