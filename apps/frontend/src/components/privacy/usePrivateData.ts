"use client";

import { useCallback, useEffect, useState } from "react";

type Loaded<T> = {
  data: T | null;
  failed: boolean;
  setData: (next: T) => void;
  retry: () => void;
};

/** Read one block of her private data, with a way to try again. */
export function usePrivateData<T>(read: () => Promise<T>): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    setFailed(false);
    read()
      .then((next) => { if (!ignore) setData(next); })
      .catch(() => { if (!ignore) setFailed(true); });
    return () => { ignore = true; };
  }, [attempt, read]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { data, failed, setData, retry };
}
