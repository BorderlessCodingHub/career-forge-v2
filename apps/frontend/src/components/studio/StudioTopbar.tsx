"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, ChartNoAxesColumn, House, Layers, Terminal, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { LocaleSwitch } from "@/components/i18n/LocaleSwitch";
import { ButtonLink } from "@/components/ui";
import { BrandLockup } from "@/components/ui/BrandLockup";
import { isRoadmapScreen } from "@/lib/fundamentals";
import { useFundamentalsHref } from "@/lib/hooks/useFundamentalsHref";
import { isAccountScreen, studioDestination, type StudioDestination } from "@/lib/studio-nav";

import { AccountLink } from "./AccountLink";

const ICONS: Record<StudioDestination, LucideIcon> = {
  home: House,
  trails: Layers,
  fundamentals: BookOpen,
  report: ChartNoAxesColumn,
};

type StudioTopbarProps = {
  pathname: string;
  signedIn: boolean;
  /** Where a visitor opens her account. */
  signInHref?: string;
};

export function StudioTopbar({ pathname, signedIn, signInHref }: StudioTopbarProps) {
  return (
    <header
      className="relative z-30 border-b border-border"
      data-testid="studio-topbar"
    >
      <div className="mx-auto flex h-16 w-[90%] max-w-[1320px] items-center justify-between gap-6 min-[901px]:h-[78px]">
        <BrandLockup markSize={32} className="shrink-0" />
        {signedIn ? <SignedIn pathname={pathname} /> : (
          <div className="flex shrink-0 items-center gap-4">
            <LocaleSwitch />
            {signInHref ? <SignInLink href={signInHref} /> : null}
          </div>
        )}
      </div>
    </header>
  );
}

function SignInLink({ href }: { href: string }) {
  const t = useTranslations("chrome");
  return (
    <ButtonLink href={href} variant="quiet" data-testid="visitor-sign-in">
      {t("signIn")}
      <ArrowUpRight className="h-4 w-4" aria-hidden />
    </ButtonLink>
  );
}

function SignedIn({ pathname }: { pathname: string }) {
  const t = useTranslations("codingAgent");
  const fundamentals = useFundamentalsHref(isRoadmapScreen(pathname));
  const links = destinations(fundamentals);
  const current = studioDestination(pathname);
  return (
    <>
      <DestinationNav links={links} current={current} />
      <div className="flex shrink-0 items-center gap-4 min-[901px]:gap-5">
        <Link
          href="/coding-agent"
          className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-text-primary transition hover:text-accent-ink"
          aria-label={t("link")}
          data-testid="coding-agent-link"
        >
          <Terminal className="h-4 w-4 text-accent-ink" aria-hidden />
          <span className="max-[900px]:hidden">{t("link")}</span>
        </Link>
        <AccountLink current={isAccountScreen(pathname)} />
      </div>
    </>
  );
}

type DestinationLink = { id: StudioDestination; href: string };

function destinations(fundamentals: string | null): DestinationLink[] {
  return [
    { id: "home", href: "/" },
    { id: "trails", href: "/forges" },
    ...(fundamentals ? [{ id: "fundamentals" as const, href: fundamentals }] : []),
    { id: "report", href: "/report" },
  ];
}

/** One list, twice: a row in the bar, and a bar at the thumb on narrow screens. */
function DestinationNav({
  links,
  current,
}: {
  links: DestinationLink[];
  current: StudioDestination | null;
}) {
  const t = useTranslations("chrome");
  return (
    <>
      <nav
        aria-label={t("navigation")}
        className="hidden h-full items-stretch gap-[clamp(18px,2.6vw,44px)] min-[901px]:flex"
        data-testid="studio-nav"
      >
        {links.map(({ id, href }) => (
          <Link
            key={id}
            href={href}
            aria-current={current === id ? "true" : undefined}
            className="-mb-px inline-flex items-center border-b-2 border-transparent text-sm font-medium text-text-secondary transition hover:text-accent-ink aria-[current]:border-accent-ink aria-[current]:text-accent-ink"
          >
            {t(`destination.${id}`)}
          </Link>
        ))}
      </nav>
      <nav
        aria-label={t("navigation")}
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface px-1 pb-[calc(6px+env(safe-area-inset-bottom))] pt-1.5 min-[901px]:hidden"
        data-testid="studio-nav-mobile"
      >
        {links.map(({ id, href }) => {
          const Icon = ICONS[id];
          return (
            <Link
              key={id}
              href={href}
              aria-current={current === id ? "true" : undefined}
              className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-center text-[11px] leading-tight text-text-secondary aria-[current]:font-semibold aria-[current]:text-accent-ink"
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              {t(`destination.${id}`)}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
