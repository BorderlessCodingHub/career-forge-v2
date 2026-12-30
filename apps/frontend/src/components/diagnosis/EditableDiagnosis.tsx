"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Plus, Sparkles, Trash2 } from "lucide-react";

import { formatGoalForDisplay } from "@/components/mentor-report/format-node-title";
import { SplitPage, StudioArt } from "@/components/studio";
import { Button } from "@/components/ui";
import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { ExperienceFields } from "@/components/diagnosis/ExperienceFields";
import { SoftGateWarningBanner } from "@/components/diagnosis/SoftGateWarningBanner";
import { CvSignalList, hasSignals } from "@/components/privacy/CvSignalList";
import { trackMessageKey } from "@/lib/goal-copy";
import { confirmDiagnosis, startForgeRunFromProfile } from "@/lib/api-client";
import { setForgeRunId } from "@/lib/forge-session";
import { isPaywallError, type PaywallError } from "@/lib/paywall";
import type { DiagnosisResponse } from "@/types/contracts";
import {
  clearStoredDiagnosis,
  getAnswers,
  getCvSignals,
  getMotivation,
  getSelectedGoal,
  getStoredDiagnosis,
  getWeeklyHours,
  getYearsXp,
  setCvSignals,
  setMotivation,
  setStoredDiagnosis,
  setWeeklyHours,
  setYearsXp,
  type YearsXpRange,
} from "@/lib/onboarding-session";

type Tone = "strength" | "gap";

function ViewItem({
  value,
  onEdit,
  onDelete,
}: {
  value: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("diagnosis");
  const shown = formatGoalForDisplay(value);
  return (
    <div
      className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated py-1 pl-3 pr-1"
    >
      <span className="min-w-0 text-sm text-text-primary [overflow-wrap:anywhere]">{shown}</span>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onEdit}
          className="grid h-9 w-9 place-items-center rounded text-accent-ink transition hover:bg-surface-selected"
          aria-label={t("edit", { item: shown })}
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="grid h-9 w-9 place-items-center rounded text-danger transition hover:bg-danger/10"
          aria-label={t("remove", { item: shown })}
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

function EditItem({
  value,
  onSave,
  onDiscard,
}: {
  value: string;
  onSave: (value: string) => void;
  onDiscard: () => void;
}) {
  const t = useTranslations("diagnosis");
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      onDiscard();
    } else {
      onSave(trimmed);
    }
  };

  return (
    <textarea
      ref={ref}
      rows={2}
      aria-label={t("editItem")}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          if (value) {
            onSave(value);
          } else {
            onDiscard();
          }
        }
      }}
    />
  );
}

function EditableList({
  title,
  items,
  tone,
  onChange,
}: {
  title: string;
  items: string[];
  tone: Tone;
  onChange: (items: string[]) => void;
}) {
  const t = useTranslations("diagnosis");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  return (
    <section className="st-field">
      <h3>{title}</h3>
      <div className="space-y-2">
        {items.map((item, index) =>
          editingIndex === index ? (
            <EditItem
              key={`${tone}-edit-${index}`}
              value={item}
              onSave={(val) => {
                const next = [...items];
                next[index] = val;
                onChange(next);
                setEditingIndex(null);
              }}
              onDiscard={() => {
                const next = items.filter((_, i) => i !== index);
                onChange(next);
                setEditingIndex(null);
              }}
            />
          ) : (
            <ViewItem
              key={`${tone}-view-${index}`}
              value={item}
              onEdit={() => setEditingIndex(index)}
              onDelete={() => {
                const next = items.filter((_, i) => i !== index);
                onChange(next);
              }}
            />
          ),
        )}
        {adding ? (
          <EditItem
            key={`${tone}-add-new`}
            value=""
            onSave={(val) => {
              onChange([...items, val]);
              setAdding(false);
            }}
            onDiscard={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border py-2.5 text-sm text-accent-ink transition hover:bg-accent/5"
          >
            <Plus size={14} />
            {tone === "strength" ? t("addStrength") : t("addGap")}
          </button>
        )}
      </div>
    </section>
  );
}

function SortableItem({ id, value }: { id: string; value: string }) {
  const t = useTranslations("diagnosis");
  const shown = formatGoalForDisplay(value);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-md border border-border bg-surface-elevated py-1 pr-3 ${
        isDragging ? "z-10 shadow-lg" : ""
      }`}
    >
      <button
        type="button"
        className="grid h-9 w-9 shrink-0 cursor-grab touch-none place-items-center text-text-muted hover:text-accent-ink active:cursor-grabbing"
        aria-label={t("reorder", { item: shown })}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={14} />
      </button>
      <span className="min-w-0 text-sm text-text-primary [overflow-wrap:anywhere]">{shown}</span>
    </div>
  );
}

function ReorderableList({
  title,
  items,
  onChange,
}: {
  title: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const t = useTranslations("diagnosis");
  const stableIdsRef = useRef<Map<string, string>>(new Map());
  const counterRef = useRef(0);

  const getStableId = (value: string): string => {
    const existing = stableIdsRef.current.get(value);
    if (existing) return existing;
    const id = `priority-${counterRef.current++}`;
    stableIdsRef.current.set(value, id);
    return id;
  };

  const ids = items.map(getStableId);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ids.indexOf(active.id as string);
    const newIndex = ids.indexOf(over.id as string);
    onChange(arrayMove(items, oldIndex, newIndex));
  };

  return (
    <section className="st-field">
      <h3>{title}</h3>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {items.map((item, index) => (
              <SortableItem
                key={ids[index]}
                id={ids[index]}
                value={item}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <p className="text-sm font-normal text-text-secondary">
        {t("reorderHint")}
      </p>
    </section>
  );
}

type EditableDiagnosisProps = {
  initialDiagnosis?: DiagnosisResponse | null;
};

export function EditableDiagnosis({ initialDiagnosis }: EditableDiagnosisProps) {
  const t = useTranslations("diagnosis");
  const tCv = useTranslations("cvData");
  const tGoal = useTranslations("goal");
  const goalKey = trackMessageKey(getSelectedGoal() ?? "");
  const router = useRouter();
  const [diagnosis, setDiagnosis] = useState<DiagnosisResponse | null>(
    () => initialDiagnosis ?? getStoredDiagnosis(),
  );
  const [cvSignals, setSignals] = useState(getCvSignals);
  const [motivation, changeMotivation] = useState(getMotivation);
  const [yearsXp, changeYearsXp] = useState<YearsXpRange | "">(() => getYearsXp() ?? "");
  const [weeklyHours, changeWeeklyHours] = useState(getWeeklyHours);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<PaywallError | null>(null);

  useEffect(() => {
    if (diagnosis) return;
    const stored = getStoredDiagnosis();
    if (stored) {
      setDiagnosis(stored);
    } else {
      router.replace("/onboarding");
    }
  }, [diagnosis, router]);

  if (!diagnosis) {
    return (
      <main className="studio-page">
        <p className="text-text-secondary">{t("loading")}</p>
      </main>
    );
  }

  const updateDiagnosis = (patch: Partial<DiagnosisResponse>) => {
    setDiagnosis((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      setStoredDiagnosis(next);
      return next;
    });
  };

  const handleConfirmAndForge = async () => {
    const goalId = getSelectedGoal();
    if (!goalId || !motivation.trim()) {
      setError(t("incomplete"));
      return;
    }
    if (diagnosis.strengths.length === 0 || diagnosis.gaps.length === 0) {
      setError(t("emptyList"));
      return;
    }

    setConfirming(true);
    setError(null);
    setPaywall(null);
    try {
      await confirmDiagnosis({
        diagnosis,
        goal_id: goalId,
        motivation: motivation.trim(),
        years_xp: yearsXp || undefined,
        weekly_hours: weeklyHours,
        answers: getAnswers(),
        cv_signals: cvSignals,
      });
      const forge = await startForgeRunFromProfile();
      setForgeRunId(forge.run_id);
      router.push("/forge");
    } catch (err) {
      if (isPaywallError(err)) {
        setPaywall(err);
        setConfirming(false);
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : t("confirmFailed"),
      );
      setConfirming(false);
    }
  };

  const handleRestart = () => {
    clearStoredDiagnosis();
    router.push("/?new=1");
  };

  return (
    <SplitPage
      className="is-long"
      data-testid="editable-diagnosis"
      eyebrow={goalKey ? tGoal(goalKey) : t("profileLabel")}
      title={t("yourDiagnosis")}
      lead={t("diagnosisLead")}
      art={<StudioArt goalId={getSelectedGoal()} value={3} />}
      aside={
        <p className="st-recap text-sm leading-6 text-text-secondary">
          <strong className="text-text-primary">{t("evidenceLead")}</strong> {t("evidenceBody")}
        </p>
      }
    >
      <div className="st-panel st-form">
        <p className="studio-tag">{t("profileLabel")}</p>
        <h2>{diagnosis.profile.label}</h2>
        {diagnosis.soft_gated && diagnosis.soft_gate_warning ? (
          <SoftGateWarningBanner warning={diagnosis.soft_gate_warning} />
        ) : null}

        <section className="st-stack" aria-labelledby="premises" data-testid="diagnosis-premises">
          <div>
            <h3 id="premises">{t("premises")}</h3>
            <p className="mt-1 text-sm text-text-secondary">{t("premisesNote")}</p>
          </div>
          <div className="st-field">
            <label htmlFor="aim">{t("aim")}</label>
            <textarea
              id="aim"
              rows={2}
              maxLength={280}
              value={motivation}
              disabled={confirming}
              onChange={(event) => {
                changeMotivation(event.target.value);
                setMotivation(event.target.value);
              }}
            />
          </div>
          <ExperienceFields
            yearsXp={yearsXp}
            weeklyHours={weeklyHours}
            hoursOptional
            onYearsXp={(value) => {
              changeYearsXp(value);
              setYearsXp(value || null);
            }}
            onWeeklyHours={(value) => {
              changeWeeklyHours(value);
              setWeeklyHours(value);
            }}
          />
        </section>

        <EditableList
          title={t("strengths")}
          tone="strength"
          items={diagnosis.strengths}
          onChange={(strengths) => updateDiagnosis({ strengths })}
        />
        <EditableList
          title={t("gaps")}
          tone="gap"
          items={diagnosis.gaps}
          onChange={(gaps) => updateDiagnosis({ gaps })}
        />
        <ReorderableList
          title={t("priorities")}
          items={diagnosis.starting_priorities}
          onChange={(starting_priorities) => updateDiagnosis({ starting_priorities })}
        />

        {hasSignals(cvSignals) ? (
          <section aria-labelledby="cv-review">
            <h3 id="cv-review">{tCv("reviewTitle")}</h3>
            <p className="mb-4 mt-1 text-sm leading-6 text-text-secondary">{tCv("reviewNote")}</p>
            <CvSignalList
              signals={cvSignals}
              disabled={confirming}
              onChange={(next) => {
                setSignals(next);
                setCvSignals(next);
              }}
            />
          </section>
        ) : null}

        {paywall ? <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} /> : null}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}

        <Button
          variant={paywall ? "ghost" : "primary"}
          data-testid="generate-roadmap"
          onClick={() => void handleConfirmAndForge()}
          disabled={confirming}
        >
          {confirming ? t("savingForge") : t("generateRoadmap")}
          <Sparkles className="h-4 w-4" aria-hidden />
        </Button>
        <Button variant="quiet" onClick={handleRestart} disabled={confirming}>
          {t("redo")}
        </Button>
      </div>
    </SplitPage>
  );
}
