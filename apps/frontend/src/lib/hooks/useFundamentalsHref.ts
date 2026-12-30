import { useEffect, useState } from "react";

import { listForges, listFundamentals } from "@/lib/api-client";
import { fundamentalsPath } from "@/lib/fundamentals";

/** The Roadmap Goal when that Goal has an edition; otherwise the first published guide. */
async function entryHref(onRoadmap: boolean): Promise<string | null> {
  const catalog = await listFundamentals();
  const published = catalog.goals.map((goal) => goal.goal_id);
  if (onRoadmap) {
    const { items } = await listForges();
    const active = items.find((item) => item.is_active);
    if (active?.goal_id && published.includes(active.goal_id)) {
      return fundamentalsPath(active.goal_id);
    }
  }
  const first = published[0];
  return first ? fundamentalsPath(first) : null;
}

/** Null until a published guide is known. */
export function useFundamentalsHref(onRoadmap: boolean): string | null {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void entryHref(onRoadmap)
      .then((next) => {
        if (!cancelled) setHref(next);
      })
      .catch(() => {
        if (!cancelled) setHref(null);
      });
    return () => {
      cancelled = true;
    };
  }, [onRoadmap]);

  return href;
}
