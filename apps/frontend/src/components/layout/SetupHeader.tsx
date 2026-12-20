"use client";

import { usePathname } from "next/navigation";

import { BrandLockup } from "@/components/ui/BrandLockup";
import { shouldShowSetupHeader } from "@/lib/product-chrome";
import { useEmailIdentity } from "@/lib/use-email-identity";

import { learnerTopbarClass, LearnerTopbarActions } from "./LearnerTopbarActions";

export function SetupHeader() {
  const pathname = usePathname();
  const signedIn = useEmailIdentity();

  if (!shouldShowSetupHeader(pathname, signedIn)) return null;

  return (
    <header className={learnerTopbarClass} data-testid="setup-topbar">
      <BrandLockup markSize={28} className="shrink-0" />
      <LearnerTopbarActions fundamentals codingAgent feedback signOut />
    </header>
  );
}
