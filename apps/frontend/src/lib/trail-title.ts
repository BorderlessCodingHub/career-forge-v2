import { useTranslations } from "next-intl";

import { trackMessageKey } from "@/lib/goal-copy";

/** Mirrors backend `artifact_title()`: how a trail she has not named is stored. */
const UNNAMED = "Roadmap · ";

/** The name she gave the trail, or its specialization in her language. */
export function useTrailTitle(): (stored: string) => string {
  const t = useTranslations("goal");
  return (stored) => {
    const name = stored.startsWith(UNNAMED) ? stored.slice(UNNAMED.length) : stored;
    const key = trackMessageKey(name);
    return key ? t(key) : name;
  };
}
