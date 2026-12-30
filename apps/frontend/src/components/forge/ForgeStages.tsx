import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";

import { FORGE_STAGES, type ForgeProgress, type ForgeStage } from "@/lib/forge-stages";

type ForgeStagesProps = {
  progress: ForgeProgress;
  /** What she told us, for the first two stages. */
  aim: string;
  priority?: string;
};

/** The five stages of a run, with what the server found in each one. */
export function ForgeStages({ progress, aim, priority }: ForgeStagesProps) {
  const t = useTranslations("forge.stage");
  const { done, note, sources, skills } = progress;
  const found: Record<ForgeStage, string | null> = {
    diagnosis: aim || null,
    skills: priority ?? null,
    materials: sources.length > 0 ? t("sources", { count: sources.length }) : null,
    connect: skills === null ? null : t("nodes", { count: skills }),
    save: null,
  };

  return (
    <ol className="st-stack">
      {FORGE_STAGES.map((stage, index) => {
        const finished = index < done;
        const current = index === done;
        return (
          <li
            key={stage}
            className={`st-stage ${finished ? "st-finished" : current ? "st-current" : ""}`}
            aria-current={current ? "step" : undefined}
            data-testid={`forge-stage-${stage}`}
          >
            {finished ? (
              <CircleCheck className="h-[22px] w-[22px]" aria-hidden />
            ) : (
              String(index + 1).padStart(2, "0")
            )}
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h2>{t(stage)}</h2>
              {index <= done && found[stage] ? <p>{found[stage]}</p> : null}
              {current && note ? <p>{note}</p> : null}
              {stage === "materials" && sources.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {sources.slice(0, 4).map((source) => (
                    <li key={source.url}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-text-primary underline-offset-2 hover:underline"
                      >
                        {source.title}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
