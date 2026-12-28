"use client";

import { Check, MessageSquare } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { SensitiveNotice } from "@/components/privacy/SensitiveNotice";
import { EvidenceBody } from "@/components/study/EvidenceBody";
import { Button } from "@/components/ui";
import { InlineConfirm } from "@/components/ui/InlineConfirm";
import { deleteStudyEvidence, listStudyEvidence, saveStudyEvidence } from "@/lib/api-client";
import type { EvidenceDraft, EvidenceKind, StudyEvidence } from "@/types/contracts";

const KINDS: EvidenceKind[] = ["explanation", "code", "result", "link"];
const BLANK: EvidenceDraft = { kind: "explanation", title: "", body: "" };

type EvidencePanelProps = {
  nodeId: string;
  roadmapId?: string | null;
  onDiscuss: (evidenceId: string) => void;
  /** The assistant is open and holds the main action. */
  quiet?: boolean;
};

/** Her own notes on what she built. Nothing leaves here unless she picks it. */
export function EvidencePanel({ nodeId, roadmapId = null, onDiscuss, quiet = false }: EvidencePanelProps) {
  const t = useTranslations("study");
  const [items, setItems] = useState<StudyEvidence[]>([]);
  const [previous, setPrevious] = useState<StudyEvidence[]>([]);
  const [draft, setDraft] = useState<EvidenceDraft>(BLANK);
  const [editing, setEditing] = useState<string | null>(null);
  // What the form held before she typed, to know whether there is something to lose.
  const [saved, setSaved] = useState<EvidenceDraft>(BLANK);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<
    "evidenceFailed" | "evidenceLoadFailed" | "removeFailed" | "saved" | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    void listStudyEvidence(nodeId, roadmapId)
      .then((next) => {
        if (cancelled) return;
        setItems(next.evidence);
        setPrevious(next.previous);
      })
      .catch(() => {
        if (!cancelled) setNotice("evidenceLoadFailed");
      });
    return () => {
      cancelled = true;
    };
  }, [nodeId, roadmapId]);

  const written =
    draft.title !== saved.title || draft.body !== saved.body || (editing !== null && draft.kind !== saved.kind);

  function reset() {
    setEditing(null);
    setDraft(BLANK);
    setSaved(BLANK);
    setReplacing(null);
  }

  function edit(item: StudyEvidence) {
    const held = { kind: item.kind, title: item.title, body: item.body };
    setEditing(item.id);
    setDraft(held);
    setSaved(held);
    setReplacing(null);
    setNotice(null);
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const stored = await saveStudyEvidence(
        { node_id: nodeId, roadmap_id: roadmapId },
        draft,
        editing,
      );
      const replaced = (current: StudyEvidence[]) =>
        current.map((item) => (item.id === stored.id ? stored : item));
      setItems((current) => (editing ? replaced(current) : [...current, stored]));
      setPrevious(replaced);
      reset();
      setNotice("saved");
    } catch {
      setNotice("evidenceFailed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setNotice(null);
    try {
      await deleteStudyEvidence(id);
      const kept = (current: StudyEvidence[]) => current.filter((item) => item.id !== id);
      setItems(kept);
      setPrevious(kept);
      if (editing === id) reset();
      setRemoving(null);
    } catch {
      setNotice("removeFailed");
    } finally {
      setBusy(false);
    }
  }

  const card = (item: StudyEvidence, earlier = false) => (
      <li key={item.id} className="st-panel">
        <p className="studio-tag">{t(`kinds.${item.kind}`)}</p>
        {item.title && <h3 className="mt-2">{item.title}</h3>}
        <EvidenceBody kind={item.kind} body={item.body} />
        {item.sensitive.length > 0 && (
          <div className="mt-3">
            <SensitiveNotice findings={item.sensitive} />
          </div>
        )}
        <div className="st-row mt-3">
          {!earlier && (
            <Button type="button" variant="ghost" onClick={() => onDiscuss(item.id)}>
              {t("discuss")}
              <MessageSquare className="h-4 w-4" aria-hidden />
            </Button>
          )}
          <Button
            type="button"
            variant="quiet"
            disabled={busy}
            onClick={() => {
              if (!written) return edit(item);
              setRemoving(null);
              setReplacing(item.id);
            }}
          >
            {t("edit")}
          </Button>
          <Button type="button" variant="quiet"
            disabled={busy}
            onClick={() => {
              setReplacing(null);
              setRemoving(item.id);
            }}
          >
            {t("remove")}
          </Button>
        </div>
        {replacing === item.id && (
          <InlineConfirm
            prompt={t("discardPrompt")}
            cancelLabel={t("discardCancel")}
            confirmLabel={t("discardConfirm")}
            busy={false}
            onCancel={() => setReplacing(null)}
            onConfirm={() => edit(item)}
          />
        )}
        {removing === item.id && (
          <InlineConfirm
            prompt={t("removePrompt")}
            cancelLabel={t("cancel")}
            confirmLabel={t("removeConfirm")}
            busy={busy}
            onCancel={() => setRemoving(null)}
            onConfirm={() => void remove(item.id)}
          />
        )}
      </li>
  );

  return (
    <div className="st-stack">
      <p className="st-lead">{t("evidenceNote")}</p>

      {items.length > 0 && (
        <ul className="space-y-3" data-testid="evidence-list">
          {items.map((item) => card(item))}
        </ul>
      )}

      <form
        className="st-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {/* Saving clears the form, so nothing typed meanwhile may be lost. */}
        <fieldset disabled={busy} className="contents">
        <label className="st-field">
          {t("kind")}
          <select
            value={draft.kind}
            onChange={(event) =>
              setDraft({ ...draft, kind: event.target.value as EvidenceKind })
            }
          >
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="st-field">
          {t("evidenceName")}
          <input
            maxLength={160}
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>
        <label className="st-field">
          {t(draft.kind === "link" ? "evidenceLink" : "evidenceBody")}
          {draft.kind === "link" ? (
            <input
              type="url"
              required
              pattern="https?://.+"
              placeholder="https://"
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              data-testid="evidence-body"
            />
          ) : (
            <textarea
              required
              rows={7}
              maxLength={20000}
              className={draft.kind === "explanation" ? "" : "font-mono"}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              data-testid="evidence-body"
            />
          )}
        </label>
        <div className="st-row">
          <Button type="submit" variant={quiet ? "ghost" : "primary"} disabled={busy || !draft.body.trim()} data-testid="evidence-save">
            {busy ? t("saving") : t(editing ? "saveEdit" : "save")}
            <Check className="h-4 w-4" aria-hidden />
          </Button>
          {editing && (
            <Button type="button" variant="quiet" onClick={reset}>
              {t("cancel")}
            </Button>
          )}
        </div>
        </fieldset>
        {notice && (
          <p
            role={notice === "saved" ? "status" : "alert"}
            className={`text-sm ${notice === "saved" ? "text-text-secondary" : "text-danger"}`}
          >
            {t(notice)}
          </p>
        )}
      </form>

      {previous.length > 0 && (
        <section data-testid="evidence-previous">
          <h2>{t("evidenceEarlier")}</h2>
          <p className="mt-1">{t("evidenceEarlierNote")}</p>
          <ul className="mt-3 space-y-3">{previous.map((item) => card(item, true))}</ul>
        </section>
      )}
    </div>
  );
}
