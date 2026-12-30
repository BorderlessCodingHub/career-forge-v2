"use client";

import { ArrowLeft, ArrowRight, Download } from "lucide-react";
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
import { MathHtml } from "@/lib/math";
import { BackLink } from "@/components/studio";
import { Button, ButtonLink } from "@/components/ui";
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
            ? "pt-3 text-2xl"
            : "pt-3 text-xl"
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
  if (block.type === "math") {
    return <MathHtml key={key} tex={block.text} display />;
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

/** Where the address points: a chapter, or a heading inside one. The first one otherwise. */
function chapterAt(sections: FundamentalsGuideSection[], hash: string): number {
  if (!hash) return 0;
  const direct = sections.findIndex((section) => section.id === hash);
  if (direct >= 0) return direct;
  const inside = sections.findIndex((section) =>
    parseCanonicalMarkdown(section.body_markdown).some(
      (block) => block.type === "heading" && block.level > 1 && headingId(block.text) === hash,
    ),
  );
  return Math.max(0, inside);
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
  const parsed = parseCanonicalMarkdown(section.body_markdown);
  // The page already has the chapter's title.
  const first = parsed[0];
  const blocks = first?.type === "heading" && first.level === 1 ? parsed.slice(1) : parsed;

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
      className="st-stack"
      data-testid="fundamentals-chapter"
      data-chapter-id={section.id}
    >
      {blocks.map((block, index) =>
        renderCanonicalBlock(block, `${section.id}-${index}`),
      )}
      {section.lab_available ? (
        <div className="st-panel st-stack items-start">
          <p className="studio-tag">{t("lab")}</p>
          <p>{t("labNote")}</p>
          <Button
            variant="ghost"
            onClick={() => void onDownloadLab()}
            disabled={downloading}
            data-testid="fundamentals-lab-download"
          >
            {downloading ? t("downloadingLab") : t("downloadLab")}
            <Download className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : null}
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
              className="pt-3 text-xl"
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
  const [failed, setFailed] = useState(false);
  const [hash, setHash] = useState("");

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void (async () => {
      try {
        const guide = await getFundamentalsGuide(goalId, locale);
        if (!cancelled) setPage(guide);
      } catch {
        try {
          const index = await listFundamentals();
          const first = index.goals[0]?.goal_id;
          if (!first || first === goalId) {
            if (!cancelled) {
              setPage(null);
              setFailed(true);
            }
            return;
          }
          const guide = await getFundamentalsGuide(first, locale);
          if (!cancelled) setPage(guide);
        } catch {
          if (!cancelled) {
              setPage(null);
              setFailed(true);
            }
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

  useEffect(() => {
    const read = () => setHash(decodeURIComponent(window.location.hash.slice(1)));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  // The chapter arrives after the browser looked for the address's anchor.
  useEffect(() => {
    if (page && hash) document.getElementById(hash)?.scrollIntoView?.();
  }, [hash, page]);

  if (!page) {
    return (
      <main className="studio-page" data-screen="fundamentals">
        <p role={failed ? "alert" : "status"}>{t(failed ? "unavailable" : "loading")}</p>
      </main>
    );
  }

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

  const at = chapterAt(chapterSections, hash);
  const chapter = chapterSections[at];
  const previous = chapterSections[at - 1];
  const following = chapterSections[at + 1];
  const goalKey = trackMessageKey(page.goal_id);
  const goalTitle = goalKey ? tGoal(goalKey) : page.goal_id;
  const studyHref = studyNode
    ? nodePath("/study", studyNode, search.get("roadmap"), { section: "concepts" })
    : null;

  return (
    <main
      className="studio-page st-reader"
      data-width="wide"
      data-screen="fundamentals"
      data-testid="fundamentals"
    >
      <aside>
        <p className="studio-tag">{t("eyebrow")}</p>
        {catalog ? (
          <nav data-testid="fundamentals-goals" aria-label={t("goals")}>
            {catalog.goals.map((goal) => {
              const titleKey = trackMessageKey(goal.goal_id);
              const open = goal.goal_id === page.goal_id;
              return (
                <Link
                  key={goal.goal_id}
                  href={fundamentalsPath(goal.goal_id)}
                  aria-current={open ? "page" : undefined}
                  data-testid={open ? "fundamentals-goal" : undefined}
                >
                  {titleKey ? tGoal(titleKey) : goal.goal_id}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </aside>

      <article
        className="st-stack min-w-0 break-words leading-7 text-text-secondary"
        data-testid="fundamentals-guide"
      >
        {studyHref ? (
          <BackLink href={studyHref} data-testid="fundamentals-back-to-study">
            {t("backToStudy")}
          </BackLink>
        ) : null}
        <p className="studio-tag">
          {chapter
            ? t("chapterOf", {
                current: String(at + 1).padStart(2, "0"),
                total: String(chapterSections.length).padStart(2, "0"),
              })
            : t("guide")}
        </p>
        <h1 id={chapter?.id} className="st-title scroll-mt-20 text-text-primary">{chapter?.title ?? goalTitle}</h1>
        {chapter ? (
          <ChapterArticle key={chapter.id} goalId={page.goal_id} section={chapter} />
        ) : (
          <LocaleArticle body={page.body_markdown} />
        )}
        <div className="st-between st-bottom">
          {previous ? (
            <a href={`#${previous.id}`} data-button="quiet">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t("previousChapter")}
            </a>
          ) : (
            <span />
          )}
          {following ? (
            <a href={`#${following.id}`} data-button="primary" data-testid="fundamentals-next">
              {t("nextChapter")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
          ) : (
            <ButtonLink href={studyHref ?? "/"}>
              {t(studyHref ? "backToStudy" : "home")}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
          )}
        </div>
      </article>

      <aside className="st-chapters">
        <p className="studio-tag">{t("inThisGuide")}</p>
        <nav data-testid="fundamentals-sections" aria-label={t("sections")}>
          {toc.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              aria-current={section.id === chapter?.id ? "true" : undefined}
            >
              {section.text}
            </a>
          ))}
        </nav>
      </aside>
    </main>
  );
}
