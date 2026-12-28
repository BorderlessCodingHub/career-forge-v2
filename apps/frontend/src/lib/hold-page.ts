/** Lies over everything else, so the page under it never holds it. */
const ON_TOP = "[data-shade],.is-drawer,script,style,next-route-announcer";

/**
 * Keeps the keyboard and the screen reader inside a panel that covers the page.
 * Answers how to let the page go. Do it before the focus goes back.
 */
export function holdPage(panel: Element | null): () => void {
  const held: Element[] = [];
  for (let inside = panel; inside && inside !== document.body; inside = inside.parentElement) {
    for (const other of Array.from(inside.parentElement?.children ?? [])) {
      if (other === inside || other.matches(ON_TOP) || other.hasAttribute("inert")) continue;
      other.setAttribute("inert", "");
      held.push(other);
    }
  }
  return () => held.forEach((element) => element.removeAttribute("inert"));
}
