"use client";

import { Activity, ArrowRight, Boxes, CircleCheck, Layers, SlidersHorizontal, Target, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Meter, OptionGroup, Sheet, StudioArt } from "@/components/studio";
import { Button } from "@/components/ui";
import { BENCH_POSITIONS, BENCH_START, BENCH_TARGET } from "@/lib/bench";
import { CAREER_GOALS } from "@/lib/onboarding-data";
import { machineOf, type Machine } from "@/lib/studio-art";

import { Dial } from "./Dial";

const ICONS: Record<Machine, LucideIcon> = {
  "rag-engineer": Layers,
  "agent-engineer": Boxes,
  "llm-evals": Activity,
  "fine-tuning": SlidersHorizontal,
};

type BenchProps = {
  goalId: string;
  onGoal: (goalId: string) => void;
  onStart: () => void;
};

/** An example for each specialization. It gives no grade and does not reach the diagnosis. */
export function Bench({ goalId, onGoal, onStart }: BenchProps) {
  const t = useTranslations("bench");
  const tGoal = useTranslations("goal");
  const [turned, setTurned] = useState<Partial<Record<Machine, number>>>({});
  const [folded, setFolded] = useState(false);

  const machine = machineOf(goalId);
  const value = turned[machine] ?? BENCH_START;
  const ideal = value === BENCH_TARGET[machine];
  const turn = (next: number) => setTurned((all) => ({ ...all, [machine]: next }));

  return (
    <main className="studio-page st-bench" data-width="wide" data-testid="bench">
      <nav className="st-tracks" aria-label={tGoal("title")}>
        {CAREER_GOALS.filter((goal) => goal.active).map((goal) => {
          const track = machineOf(goal.id);
          const Icon = ICONS[track];
          return (
            <button
              key={goal.id}
              type="button"
              data-testid={`goal-${goal.id}`}
              aria-pressed={goal.id === goalId}
              onClick={() => onGoal(goal.id)}
            >
              <Icon className="h-[19px] w-[19px] shrink-0" aria-hidden />
              {t(`track.${track}`)}
            </button>
          );
        })}
      </nav>
      <div className="st-bench-grid">
        <div className="st-instrument">
          <div className="st-between">
            <p className="studio-tag">
              {t("figure", {
                number: String(CAREER_GOALS.findIndex((goal) => goal.id === goalId) + 1).padStart(2, "0"),
                name: t(`labs.${machine}.name`),
              })}
            </p>
            <Button type="button" variant="ghost" aria-pressed={folded} onClick={() => setFolded(!folded)}>
              {t(folded ? "unfold" : "fold")}
              <Layers className="h-4 w-4" aria-hidden />
            </Button>
          </div>
          <Sheet>
            <StudioArt goalId={machine} value={value} compact={folded} />
          </Sheet>
          <Meter
            label={t("readings")}
            items={[1, 2, 3].map((reading) => ({
              name: t(`labs.${machine}.labels.${reading}`),
              value: t(`labs.${machine}.readings.${value}.${reading}`),
            }))}
          />
        </div>
        <div className="st-settings">
          <p className="studio-tag">
            <b aria-hidden /> {t("eyebrow", { track: t(`short.${machine}`) })}
          </p>
          <h1 className="st-title">{t(`labs.${machine}.title`)}</h1>
          <p className="st-copy">{t(`labs.${machine}.prompt`)}</p>
          <div className="st-control">
            <Dial
              value={value}
              label={t("dial", { value })}
              onTurn={() => turn((value % BENCH_POSITIONS.length) + 1)}
            />
            <div>
              <h2 id="bench-control">{t(`labs.${machine}.control`)}</h2>
              <OptionGroup
                labelledBy="bench-control"
                options={BENCH_POSITIONS}
                value={value}
                onChange={turn}
              />
            </div>
          </div>
          <div className={`st-signal ${ideal ? "st-success" : ""}`} role="status">
            {ideal ? (
              <CircleCheck className="h-5 w-5 shrink-0" aria-hidden />
            ) : (
              <Target className="h-5 w-5 shrink-0" aria-hidden />
            )}
            <div>
              <p className="studio-tag">
                {t(ideal ? "ideal" : turned[machine] ? "adjust" : "first")}
              </p>
              <p>{t(`labs.${machine}.notes.${value}`)}</p>
            </div>
          </div>
          <p className="text-sm text-text-secondary">{t("illustrative")}</p>
          <div className="st-row st-create">
            <Button type="button" data-testid="bench-create" onClick={onStart}>
              {t("create")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
            <Button type="button" variant="quiet" onClick={onStart}>
              {t("skip")}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
