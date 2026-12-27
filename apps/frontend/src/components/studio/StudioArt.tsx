import { publicAssetPath } from "@/lib/brand-assets";
import { trackMessageKey } from "@/lib/goal-copy";

/** The machine of a specialization. Decoration: the text beside it says the same. */
export function StudioArt({ goalId, className = "" }: { goalId?: string | null; className?: string }) {
  const known = goalId && trackMessageKey(goalId) ? goalId : "rag-engineer";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static SVG from public/studio
    <img
      src={publicAssetPath(`studio/${known}.svg`)}
      alt=""
      width={640}
      height={480}
      className={`studio-art h-auto w-full ${className}`.trim()}
    />
  );
}
