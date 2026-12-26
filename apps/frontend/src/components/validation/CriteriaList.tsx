import type { CriterionScore } from "@/types/contracts";

/** What each criterion added to the grade. */
export function CriteriaList({ criteria }: { criteria: CriterionScore[] }) {
  return (
    <ol className="mt-3 space-y-3">
      {criteria.map((item, index) => (
        <li key={index} className="flex items-start justify-between gap-4 text-sm">
          <div className="min-w-0">
            <p className="break-words text-text-primary">{item.criterion}</p>
            {item.feedback && (
              <p className="mt-1 break-words text-text-secondary">{item.feedback}</p>
            )}
          </div>
          <span className="shrink-0 font-mono text-text-primary">{item.score}/100</span>
        </li>
      ))}
    </ol>
  );
}
