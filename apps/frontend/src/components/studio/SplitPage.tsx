import type { ReactNode } from "react";

type SplitPageProps = {
  back?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  /** An illustration under the text. It leaves on narrow screens. */
  art?: ReactNode;
  /** What else belongs on the side of the title. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
  "data-screen"?: string;
};

/** Two halves: what this screen is about, and the panel where she acts. */
export function SplitPage({
  back,
  eyebrow,
  title,
  lead,
  art,
  aside,
  children,
  className = "",
  ...data
}: SplitPageProps) {
  return (
    <main className={`studio-page st-split ${className}`.trim()} {...data}>
      <div>
        {back}
        {eyebrow ? <p className="studio-tag">{eyebrow}</p> : null}
        <h1 className="st-title">{title}</h1>
        {lead ? <div className="st-copy">{lead}</div> : null}
        {art ? <div className="st-ketch">{art}</div> : null}
        {aside}
      </div>
      {children}
    </main>
  );
}
