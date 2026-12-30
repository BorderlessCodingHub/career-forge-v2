import { useEffect, useState } from "react";

import { getStudyDesk } from "@/lib/api-client";

/** Whether this Roadmap is not the active one. The map shows only the active one. */
export function useElsewhere(nodeId: string | null, roadmapId: string | null): boolean {
  const [elsewhere, setElsewhere] = useState(false);
  useEffect(() => {
    setElsewhere(false);
    // Without a Roadmap in the address, the screen is about the active one.
    if (!nodeId || !roadmapId) return;
    let cancelled = false;
    void getStudyDesk(nodeId, roadmapId)
      .then((desk) => !cancelled && setElsewhere(!desk.active))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [nodeId, roadmapId]);
  return elsewhere;
}
