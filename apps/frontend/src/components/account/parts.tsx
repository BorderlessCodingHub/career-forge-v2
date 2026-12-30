import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ProductEntryGate } from "@/components/auth/ProductEntryGate";
import { BackLink, PageHeading } from "@/components/studio";

type AccountScreenProps = {
  /** Where the way back leads. Without it, this is the first screen of the account. */
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  "data-testid"?: string;
};

/** An account screen: a heading and panels in two columns. */
export function AccountScreen({ back, children, "data-testid": testId, ...heading }: AccountScreenProps) {
  return (
    <main className="studio-page ac-page" data-testid={testId}>
      <PageHeading
        back={back ? <BackLink href={back.href}>{back.label}</BackLink> : null}
        {...heading}
      />
      {children}
    </main>
  );
}

/** The same, for screens that need her to be signed in. */
export function PrivateAccountScreen(props: AccountScreenProps) {
  return (
    <ProductEntryGate>
      <AccountScreen {...props} />
    </ProductEntryGate>
  );
}

export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="st-panel ac-panel">
      <div className="ac-between">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

type RowProps = { icon?: LucideIcon; label: ReactNode; detail?: ReactNode; children?: ReactNode };

export function Row({ icon: Icon, label, detail, children }: RowProps) {
  return (
    <div className="ac-row">
      {Icon ? <Icon className="h-5 w-5 shrink-0" aria-hidden /> : null}
      <div>
        <strong>{label}</strong>
        {detail ? <p className="ac-detail">{detail}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function NavRow({
  href, icon: Icon, label, detail,
}: { href: string; icon: LucideIcon; label: string; detail?: ReactNode }) {
  return (
    <Link href={href} className="ac-row ac-route">
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span>
        <strong>{label}</strong>
        {detail ? <span className="ac-detail">{detail}</span> : null}
      </span>
      <ChevronRight className="h-[18px] w-[18px] shrink-0" aria-hidden />
    </Link>
  );
}
