"use client";

import { Figtree } from "next/font/google";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { isStudioRoute, showsStudioTopbar } from "@/lib/studio-nav";
import { useEmailIdentity } from "@/lib/use-email-identity";

import { StudioTopbar } from "./StudioTopbar";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-studio" });

/** The learner's area. Its colors and type stop here: see studio.css. */
export function StudioArea({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const signedIn = useEmailIdentity();

  if (!isStudioRoute(pathname)) return <>{children}</>;

  return (
    <div data-area="studio" className={`${figtree.variable} font-sans`}>
      {showsStudioTopbar(pathname, signedIn) ? (
        <StudioTopbar pathname={pathname} signedIn={signedIn} />
      ) : null}
      {children}
    </div>
  );
}
