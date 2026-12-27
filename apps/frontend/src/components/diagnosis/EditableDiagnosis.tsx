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
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";

import { formatGoalForDisplay } from "@/components/mentor-report/format-node-title";
import { PageHeading } from "@/components/studio";
import { Button } from "@/components/ui";
import { PaywallPanel } from "@/components/billing/PaywallPanel";
import { ExperienceFields } from "@/components/diagnosis/ExperienceFields";
import { SoftGateWarningBanner } from "@/components/diagnosis/SoftGateWarningBanner";
import { CvSignalList, hasSignals } from "@/components/privacy/CvSignalList";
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

type Tone = "strength" | "gap" | "priority";

const TONE_CLASSES: Record<Tone, string> = {
  strength: "border-success/20 bg-success/5",
  gap: "border-warning/20 bg-warning/5",
  priority: "border-accent/20 bg-accent/5",
};

const TONE_ITEM_CLASSES: Record<Tone, string> = {
  strength: "border-success/15",
  gap: "border-warning/15",
  priority: "border-accent/15",
};

function ViewItem({
  value,
  tone,
  onEdit,
  onDelete,
}: {
  value: string;
  tone: Tone;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("diagnosis");
  const shown = formatGoalForDisplay(value);
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 ${TONE_ITEM_CLASSES[tone]}`}
    >
      <span className="min-w-0 text-sm text-text-primary [overflow-wrap:anywhere]">{shown}</span>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onEdit}
          className="rounded p-2 text-accent-ink transition hover:bg-accent/10"
          aria-label={t("edit", { item: shown })}
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="rounded p-2 text-danger transition hover:bg-red-500/10"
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
  tone,
  onSave,
  onDiscard,
}: {
  value: string;
  tone: Tone;
  onSave: (value: string) => void;
  onDiscard: () => void;
}) {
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
      className={`min-h-[72px] w-full resize-none rounded-md border px-3 py-2 text-sm text-text-primary outline-none ring-accent focus:ring-2 ${TONE_ITEM_CLASSES[tone]} bg-bg`}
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
    <div className={`rounded-md border p-5 ${TONE_CLASSES[tone]}`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium uppercase tracking-wide text-text-secondary">
          {title}
        </h3>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-text-muted">
          {items.length}
        </span>
      </div>
      <div className="space-y-2">
        {items.map((item, index) =>
          editingIndex === index ? (
            <EditItem
              key={`${tone}-edit-${index}`}
              value={item}
              tone={tone}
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
              tone={tone}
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
            tone={tone}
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
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-accent/30 py-2 text-sm text-accent-ink transition hover:bg-accent/5"
          >
            <Plus size={14} />
            {tone === "strength" ? t("addStrength") : t("addGap")}
          </button>
        )}
      </div>
    </div>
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
      className={`flex items-center gap-3 rounded-md border px-3 py-2 ${TONE_ITEM_CLASSES.priority} ${
        isDragging ? "z-10 shadow-lg" : ""
      }`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-accent-mint/50 hover:text-accent-mint active:cursor-grabbing"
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
    <div className={`rounded-md border p-5 ${TONE_CLASSES.priority}`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium uppercase tracking-wide text-text-secondary">
          {title}
        </h3>
        <span className="rounded-full bg-surface px-2 py-0.5 text-xs text-text-muted">
          {items.length}
        </span>
      </div>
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
      <p className="mt-3 text-center text-xs text-text-muted">
        {t("reorderHint")}
      </p>
    </div>
  );
}

type EditableDiagnosisProps = {
  initialDiagnosis?: DiagnosisResponse | null;
};

export function EditableDiagnosis({ initialDiagnosis }: EditableDiagnosisProps) {
  const t = useTranslations("diagnosis");
  const tCv = useTranslations("cvData");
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
    <main
      className="studio-page"
      data-testid="editable-diagnosis"
    >
        <PageHeading
          eyebrow={
            <>
              {t("profile")} {diagnosis.profile.label}
            </>
          }
          title={t("yourDiagnosis")}
          lead={t("diagnosisLead")}
        />

        <section
          className="mb-6 space-y-5 rounded-card border border-border bg-surface p-5 sm:p-6"
          aria-labelledby="premises"
          data-testid="diagnosis-premises"
        >
          <div>
            <h2 id="premises" className="text-lg text-text-primary">
              {t("premises")}
            </h2>
            <p className="mt-1 text-sm leading-6 text-text-secondary">{t("premisesNote")}</p>
          </div>
          <div>
            <label htmlFor="aim" className="text-sm font-bold text-text-primary">
              {t("aim")}
            </label>
            <textarea
              id="aim"
              maxLength={280}
              className="mt-2 min-h-20 w-full resize-y rounded-md border border-border bg-bg px-3.5 py-3 text-sm text-text-primary"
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

        {diagnosis.soft_gated && diagnosis.soft_gate_warning ? (
          <div className="mb-6">
            <SoftGateWarningBanner warning={diagnosis.soft_gate_warning} />
          </div>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-3">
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
            onChange={(starting_priorities) =>
              updateDiagnosis({ starting_priorities })
            }
          />
        </div>

        {hasSignals(cvSignals) ? (
          <section
            className="mt-6 rounded-md border border-border bg-surface p-5"
            aria-labelledby="cv-review"
          >
            <h2 id="cv-review" className="text-sm font-semibold text-text-primary">
              {tCv("reviewTitle")}
            </h2>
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

        <div className="mt-6 rounded-md border border-border bg-surface p-5 text-sm text-text-secondary">
          <strong className="text-text-primary">{t("evidenceLead")}</strong>{" "}
          {t("evidenceBody")}
        </div>

        {paywall ? (
          <div className="mt-6">
            <PaywallPanel checkoutAvailable={paywall.checkoutAvailable} />
          </div>
        ) : null}
        {error && (
          <p role="alert" className="mt-6 rounded-md border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-4">
          <Button
            variant={paywall ? "ghost" : "primary"}
            data-testid="generate-roadmap"
            onClick={() => void handleConfirmAndForge()}
            disabled={confirming}
          >
            {confirming ? t("savingForge") : t("generateRoadmap")}
          </Button>
          <Button variant="ghost" onClick={handleRestart} disabled={confirming}>
            {t("redo")}
          </Button>
        </div>
    </main>
  );
}
