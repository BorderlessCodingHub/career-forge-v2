import { useEffect, useState } from "react";

/** Where the studio layout becomes one column. The same width as in studio-screens.css. */
export const NARROW = "(max-width: 900px)";

/** False until the browser answers, so the server and the first render agree. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}
