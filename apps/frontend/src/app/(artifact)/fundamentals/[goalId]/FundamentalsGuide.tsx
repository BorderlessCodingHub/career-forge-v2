"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

import {
  downloadFundamentalsLab,
  getFundamentalsGuide,
  listFundamentals,
} from "@/lib/api-client";
import {
  parseCanonicalMarkdown,
  type CanonicalBlock,
} from "@/lib/canonical-content";
import { fundamentalsPath } from "@/lib/fundamentals";
import { parseFundamentalsMarkdown } from "@/lib/fundamentals-markdown";
import { trackMessageKey } from "@/lib/goal-copy";
import { renderInlineMarkdown } from "@/lib/inline-markdown";
import { PageHeading } from "@/components/studio";
import { nodePath } from "@/lib/study-path";
import type { Locale } from "@/lib/locale";
import type {
  FundamentalsCatalog,
  FundamentalsGuide as FundamentalsGuidePage,
  FundamentalsGuideSection,
} from "@/types/contracts";

function headingId(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function renderCanonicalBlock(block: CanonicalBlock, key: string): ReactNode {
  if (block.type === "heading") {
    const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
    const id = block.level === 1 ? undefined : headingId(block.text);
    return (
      <Tag
        key={key}
        id={id}
        className={
          block.level === 1
            ? "text-2xl font-semibold leading-snug text-text-primary"
            : "text-xl font-semibold leading-snug text-text-primary"
        }
      >
        {renderInlineMarkdown(block.text)}
      </Tag>
    );
  }
  if (block.type === "list") {
    const ListTag = block.ordered ? "ol" : "ul";
    return (
      <ListTag
        key={key}
        className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}
      >
        {block.items.map((item, index) => (
          <li key={`${key}-${index}`}>{renderInlineMarkdown(item)}</li>
        ))}
      </ListTag>
    );
  }
  if (block.type === "table") {
    return (
      <div key={key} className="relative overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              {block.headers.map((header, index) => (
                <th
                  key={`${key}-h-${index}`}
                  className="px-2 py-1.5 font-semibold text-text-primary"
                >
                  {renderInlineMarkdown(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={`${key}-r-${rowIndex}`} className="border-b border-border/60">
                {row.map((cell, cellIndex) => (
                  <td key={`${key}-c-${rowIndex}-${cellIndex}`} className="px-2 py-1.5 align-top">
                    {renderInlineMarkdown(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.type === "code") {
    return (
      <pre
        key={key}
        className="relative overflow-x-auto rounded-md border border-border bg-surface p-3 text-sm leading-6 text-text-primary"
      >
        <code>{block.text}</code>
      </pre>
    );
  }
  if (block.type === "callout") {
    return (
      <blockquote
        key={key}
        className="border-l-2 border-border pl-4 text-text-secondary"
      >
        {block.label ? (
          <p className="font-semibold text-text-primary">
            {renderInlineMarkdown(block.label)}
          </p>
        ) : null}
        <p>{renderInlineMarkdown(block.text)}</p>
      </blockquote>
    );
  }
  if (block.type === "figure") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img key={key} src={block.src} alt={block.alt} className="max-w-full" />
    );
  }
  if (block.type === "quiz") {
    return (
      <div key={key} className="space-y-2 rounded-md border border-border p-4">
        <p className="font-medium text-text-primary">
          {renderInlineMarkdown(block.prompt)}
        </p>
        <ul className="list-disc space-y-1 pl-5">
          {block.options.map((option) => (
            <li key={option.key}>
              {option.key}) {renderInlineMarkdown(option.text)}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return <p key={key}>{renderInlineMarkdown(block.text)}</p>;
}

function ChapterArticle({
  goalId,
  section,
}: {
  goalId: string;
  section: FundamentalsGuideSection;
}) {
  const t = useTranslations("fundamentals");
  const [downloading, setDownloading] = useState(false);
  const blocks = parseCanonicalMarkdown(section.body_markdown);

  async function onDownloadLab() {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadFundamentalsLab(goalId, section.id);
    } catch {
      // Keep the chapter readable; the button label resets below.
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section
      id={section.id}
      className="scroll-mt-8 space-y-4"
      data-testid="fundamentals-chapter"
      data-chapter-id={section.id}
    >
      {section.lab_available ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void onDownloadLab()}
            disabled={downloading}
            data-testid="fundamentals-lab-download"
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text-primary hover:border-accent disabled:opacity-60"
          >
            {downloading ? t("downloadingLab") : t("downloadLab")}
          </button>
        </div>
      ) : null}
      {blocks.map((block, index) =>
        renderCanonicalBlock(block, `${section.id}-${index}`),
      )}
    </section>
  );
}

function LocaleArticle({ body }: { body: string }) {
  const blocks = parseFundamentalsMarkdown(body);
  return (
    <>
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          const Tag = block.level === 2 ? "h2" : "h3";
          return (
            <Tag
              key={block.id}
              id={block.id}
              className="text-xl font-semibold leading-snug text-text-primary"
            >
              {block.text}
            </Tag>
          );
        }
        if (block.type === "video") {
          return (
            <iframe
              key={block.videoId}
              title="YouTube video"
              src={`https://www.youtube.com/embed/${block.videoId}`}
              className="aspect-video w-full rounded-md border border-border"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          );
        }
        return <p key={index}>{block.text}</p>;
      })}
    </>
  );
}

export default function FundamentalsGuide() {
  const params = useParams<{ goalId: string }>();
  const goalId = params.goalId;
  const search = useSearchParams();
  const studyNode = search.get("node");
  const locale = useLocale() as Locale;
  const tGoal = useTranslations("goal");
  const t = useTranslations("fundamentals");
  const [page, setPage] = useState<FundamentalsGuidePage | null>(null);
  const [catalog, setCatalog] = useState<FundamentalsCatalog | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const guide = await getFundamentalsGuide(goalId, locale);
        if (!cancelled) setPage(guide);
      } catch {
        try {
          const index = await listFundamentals();
          const first = index.goals[0]?.goal_id;
          if (!first || first === goalId) {
            if (!cancelled) setPage(null);
            return;
          }
          const guide = await getFundamentalsGuide(first, locale);
          if (!cancelled) setPage(guide);
        } catch {
          if (!cancelled) setPage(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goalId, locale]);

  useEffect(() => {
    let cancelled = false;
    void listFundamentals()
      .then((index) => {
        if (!cancelled) setCatalog(index);
      })
      .catch(() => {
        if (!cancelled) setCatalog(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The chapters arrive after the browser looked for the address's anchor.
  useEffect(() => {
    if (!page) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView?.();
  }, [page]);

  if (!page) return null;

  const chapterSections = page.sections ?? [];
  const useChapters = chapterSections.length > 0;
  const toc = useChapters
    ? chapterSections.map((section) => ({
        id: section.id,
        text: section.title,
      }))
    : parseFundamentalsMarkdown(page.body_markdown)
        .filter(
          (block): block is Extract<typeof block, { type: "heading" }> =>
            block.type === "heading" && block.level === 2,
        )
        .map((block) => ({ id: block.id, text: block.text }));

  const goalKey = trackMessageKey(page.goal_id);

  return (
    <main
      className="studio-page"
      data-width="wide"
      data-screen="fundamentals"
      data-testid="fundamentals"
    >
      <PageHeading
        eyebrow={t("eyebrow")}
        title={goalKey ? tGoal(goalKey) : page.goal_id}
        lead={t("lead")}
      />
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[13rem_minmax(0,1fr)_14rem] lg:items-start">
      <aside className="lg:sticky lg:top-8">
        {catalog ? (
          <nav data-testid="fundamentals-goals" aria-label={t("goals")}>
            <ol className="space-y-2">
              {catalog.goals.map((goal) => {
                const titleKey = trackMessageKey(goal.goal_id);
                const title = titleKey ? tGoal(titleKey) : goal.goal_id;
                const open = goal.goal_id === page.goal_id;
                return (
                  <li key={goal.goal_id}>
                    <Link
                      href={fundamentalsPath(goal.goal_id)}
                      aria-current={open ? "page" : undefined}
                      data-testid={open ? "fundamentals-goal" : undefined}
                      className={
                        open
                          ? "text-sm font-semibold text-text-primary"
                          : "text-sm text-text-secondary hover:text-text-primary"
                      }
                    >
                      {title}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </nav>
        ) : null}
      </aside>
      <article
        className="min-w-0 space-y-8 break-words text-base leading-7 text-text-secondary"
        data-testid="fundamentals-guide"
      >
        {studyNode ? (
          <Link
            href={nodePath("/study", studyNode, search.get("roadmap"), { section: "concepts" })}
            className="text-sm font-medium text-text-primary underline underline-offset-4"
            data-testid="fundamentals-back-to-study"
          >
            {t("backToStudy")}
          </Link>
        ) : null}
        {useChapters ? (
          chapterSections.map((section) => (
            <ChapterArticle
              key={section.id}
              goalId={page.goal_id}
              section={section}
            />
          ))
        ) : (
          <LocaleArticle body={page.body_markdown} />
        )}
      </article>
      <nav
        className="text-sm lg:sticky lg:top-8 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto"
        data-testid="fundamentals-sections"
        aria-label={t("sections")}
      >
        <ol className="space-y-2">
          {toc.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="text-text-secondary hover:text-text-primary"
              >
                {section.text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      </div>
    </main>
  );
}
