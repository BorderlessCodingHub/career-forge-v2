// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StudioArea } from "@/components/studio";
import { getFundamentalsGuide, openForge } from "@/lib/api-client";
import type { Locale } from "@/lib/locale";
import { getSelectedGoal, setSelectedGoal } from "@/lib/onboarding-session";

import FundamentalsGuide from "./FundamentalsGuide";

const navigation = vi.hoisted(() => ({
  goalId: "rag-engineer",
  push: vi.fn((href: string) => {
    navigation.goalId = href.split("/").filter(Boolean).pop() ?? navigation.goalId;
  }),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ goalId: navigation.goalId }),
  usePathname: () => `/fundamentals/${navigation.goalId}`,
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: ReactNode;
    href: string;
  }) => (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        event.preventDefault();
        navigation.push(href);
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/user-session", () => ({
  hasEmailIdentity: () => true,
  loadEmailIdentitySession: async () => "user-ana",
  subscribeEmailIdentity: () => () => undefined,
  signOut: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({
  getFundamentalsGuide: vi.fn(),
  listFundamentals: vi.fn(async () => ({
    goals: [
      { goal_id: "rag-engineer" },
      { goal_id: "agent-engineer" },
      { goal_id: "fine-tuning" },
    ],
  })),
  openForge: vi.fn(),
  syncRoadmap: vi.fn(),
  updateMyLocale: vi.fn(),
  getMyProfile: vi.fn(async () => ({ email: "ana@example.com" })),
}));

const GUIDE = [
  "A production RAG system retrieves passages first, then asks the model to answer from those passages.",
  "",
  "## Retrieve before the model writes",
  "",
  "The question hits the store first.",
  "",
  "## Watch the retrieval loop",
  "",
  "https://www.youtube.com/watch?v=T-D1OfcDW1M",
  "",
].join("\n");

const AGENT_GUIDE = ["## Choose the next tool", "", "An agent chooses a tool.", ""].join("\n");
const TUNE_GUIDE = [
  "## Tune only what the prompt cannot hold",
  "",
  "A weight update does not put a new fact in the prompt.",
  "",
].join("\n");

const PORTUGUESE = [
  "Um sistema de RAG em produção recupera passagens primeiro e só então pede ao modelo que responda a partir dessas passagens.",
  "",
  "## Recupere antes de o modelo escrever",
  "",
  "A pergunta chega ao acervo primeiro.",
  "",
  "## Observe o ciclo de recuperação",
  "",
  "https://www.youtube.com/watch?v=PtBrRagVid1",
  "",
].join("\n");

function localeCookie(): string | undefined {
  return document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("cf_locale="))
    ?.slice("cf_locale=".length);
}

/** The signed-in page: the shell's locale control refreshes, and that refresh is the locale. */
function SignedInGuide() {
  const [locale, setLocale] = useState<Locale>("pt-BR");
  (globalThis as { __cfLocale?: string }).__cfLocale = locale;
  useEffect(() => {
    navigation.refresh.mockImplementation(() => {
      setLocale(localeCookie() === "pt-BR" ? "pt-BR" : "en");
    });
  }, []);
  return (
    <StudioArea>
      <FundamentalsGuide />
    </StudioArea>
  );
}

afterEach(() => {
  cleanup();
  navigation.goalId = "rag-engineer";
  navigation.push.mockClear();
  navigation.refresh.mockReset();
  vi.mocked(openForge).mockClear();
  delete (globalThis as { __cfLocale?: string }).__cfLocale;
  document.cookie = "cf_locale=; Path=/; Max-Age=0";
});

describe("Fundamentals guide", () => {
  it("shows the Goal, the guide, that guide's sections, and plays its YouTube video", async () => {
    vi.mocked(getFundamentalsGuide).mockImplementation(async (goalId, locale) => {
      expect(goalId).toBe("rag-engineer");
      expect(locale).toBe("en");
      return {
        goal_id: "rag-engineer",
        locale: "en",
        body_markdown: GUIDE,
      };
    });

    render(<FundamentalsGuide />);

    expect((await screen.findByTestId("fundamentals-goal")).textContent).toBe(
      "Production RAG & Advanced Retrieval",
    );
    const guide = screen.getByTestId("fundamentals-guide");
    expect(guide.textContent).toContain("The question hits the store first.");
    expect(guide.querySelector("#retrieve-before-the-model-writes")?.textContent).toBe(
      "Retrieve before the model writes",
    );

    const sections = screen.getByTestId("fundamentals-sections");
    const links = Array.from(sections.querySelectorAll("a")).map((link) => ({
      text: link.textContent,
      href: link.getAttribute("href"),
    }));
    expect(links).toEqual([
      {
        text: "Retrieve before the model writes",
        href: "#retrieve-before-the-model-writes",
      },
      {
        text: "Watch the retrieval loop",
        href: "#watch-the-retrieval-loop",
      },
    ]);
    expect(sections.textContent).not.toContain("The question hits the store first.");

    const video = screen.getByTitle("YouTube video");
    expect(video.tagName).toBe("IFRAME");
    expect(video.getAttribute("src")).toBe(
      "https://www.youtube.com/embed/T-D1OfcDW1M",
    );
    expect(guide.contains(video)).toBe(true);
  });

  it("renders published chapter sections and TOC from the guide payload", async () => {
    vi.mocked(getFundamentalsGuide).mockImplementation(async (goalId, locale) => {
      expect(goalId).toBe("rag-engineer");
      expect(locale).toBe("en");
      return {
        goal_id: "rag-engineer",
        locale: "en",
        body_markdown: "# What RAG Solves\n\nChapter body.\n",
        sections: [
          {
            id: "rag.m01.c01",
            title: "What RAG Solves—and What It Does Not",
            order: 1,
            lab_available: true,
            body_markdown: [
              "# What RAG Solves—and What It Does Not",
              "",
              "> **Engineering question:** When does retrieval help?",
              "",
              "It simply has **not been given** the *Orion* runbook.",
              "",
              "## Learning objectives",
              "",
              "1. Explain the distinction between parameters and sources.",
              "",
              "| Session | Sections |",
              "|---|---|",
              "| 1 | Why this problem exists |",
              "",
              "```python",
              "print('rag')",
              "```",
              "",
            ].join("\n"),
          },
          {
            id: "rag.m01.c02",
            title: "The Two Pipelines: Indexing and Answering",
            order: 2,
            lab_available: false,
            body_markdown: "# The Two Pipelines: Indexing and Answering\n\nSecond chapter.\n",
          },
        ],
      };
    });

    render(<FundamentalsGuide />);

    const guide = await screen.findByTestId("fundamentals-guide");
    expect(guide.textContent).toContain("When does retrieval help?");
    expect(guide.textContent).toContain("Explain the distinction between parameters and sources.");
    expect(guide.textContent).toContain("print('rag')");
    expect(guide.textContent).not.toContain("**not been given**");
    expect(guide.querySelector("strong")?.textContent).toBe("not been given");
    expect(guide.querySelector("em")?.textContent).toBe("Orion");
    expect(guide.querySelector("ol")?.textContent).toContain(
      "Explain the distinction between parameters and sources.",
    );
    expect(guide.querySelector("table")?.textContent).toContain("Why this problem exists");
    expect(guide.querySelector("#rag\\.m01\\.c01") || guide.querySelector('[id="rag.m01.c01"]')).toBeTruthy();
    expect(guide.querySelectorAll('[data-testid="fundamentals-chapter"]')).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "What RAG Solves—and What It Does Not",
    );
    expect(screen.getAllByTestId("fundamentals-lab-download")).toHaveLength(1);
    expect(guide.textContent).not.toContain("Second chapter.");
    expect(screen.getByTestId("fundamentals-next").getAttribute("href")).toBe("#rag.m01.c02");

    const sections = screen.getByTestId("fundamentals-sections");
    const links = Array.from(sections.querySelectorAll("a")).map((link) => ({
      text: link.textContent,
      href: link.getAttribute("href"),
    }));
    expect(links).toEqual([
      {
        text: "What RAG Solves—and What It Does Not",
        href: "#rag.m01.c01",
      },
      {
        text: "The Two Pipelines: Indexing and Answering",
        href: "#rag.m01.c02",
      },
    ]);

    // An address keeps working, for a chapter and for a heading inside one.
    const open = (hash: string) =>
      act(() => {
        window.location.hash = hash;
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
    open("#rag.m01.c02");
    expect(screen.getByTestId("fundamentals-guide").textContent).toContain("Second chapter.");
    open("#learning-objectives");
    expect(screen.getByTestId("fundamentals-guide").textContent).toContain("Explain the distinction");
    open("");
  });

  it("lists published Goals in catalog order and opening another leaves the Roadmap Goal", async () => {
    navigation.goalId = "fine-tuning";
    setSelectedGoal("fine-tuning");
    vi.mocked(getFundamentalsGuide).mockImplementation(async (goalId, locale) => {
      expect(locale).toBe("en");
      const bodies: Record<string, string> = {
        "rag-engineer": GUIDE,
        "agent-engineer": AGENT_GUIDE,
        "fine-tuning": TUNE_GUIDE,
      };
      return {
        goal_id: goalId,
        locale: "en",
        body_markdown: bodies[goalId] ?? GUIDE,
      };
    });

    const view = render(<FundamentalsGuide />);

    const goals = await screen.findByTestId("fundamentals-goals");
    expect(
      Array.from(goals.querySelectorAll("a")).map((link) => ({
        text: link.textContent,
        href: link.getAttribute("href"),
      })),
    ).toEqual([
      {
        text: "Production RAG & Advanced Retrieval",
        href: "/fundamentals/rag-engineer",
      },
      { text: "Agent Engineering", href: "/fundamentals/agent-engineer" },
      { text: "Fine-Tuning & Alignment", href: "/fundamentals/fine-tuning" },
    ]);
    expect(goals.textContent).not.toContain("LLM Evaluation");
    expect((await screen.findByTestId("fundamentals-guide")).textContent).toContain(
      "A weight update does not put a new fact in the prompt.",
    );

    fireEvent.click(screen.getByRole("link", { name: "Agent Engineering" }));
    view.rerender(<FundamentalsGuide />);

    expect((await screen.findByTestId("fundamentals-guide")).textContent).toContain(
      "An agent chooses a tool.",
    );
    expect(screen.getByTestId("fundamentals-goal").textContent).toBe("Agent Engineering");
    expect(getSelectedGoal()).toBe("fine-tuning");
    expect(openForge).not.toHaveBeenCalled();
  });

  it("opens the Portuguese edition for the same Goal and follows the locale control back to English", async () => {
    vi.mocked(getFundamentalsGuide).mockImplementation(async (goalId, locale) => {
      if (goalId !== "rag-engineer") throw new Error(`opened ${goalId}`);
      if (locale === "pt-BR") {
        return {
          goal_id: "rag-engineer",
          locale: "pt-BR",
          body_markdown: PORTUGUESE,
        };
      }
      if (locale === "en") {
        return {
          goal_id: "rag-engineer",
          locale: "en",
          body_markdown: GUIDE,
        };
      }
      throw new Error(`unexpected locale ${locale}`);
    });
    vi.mocked(getFundamentalsGuide).mockClear();

    render(<SignedInGuide />);

    expect((await screen.findByTestId("fundamentals-goal")).textContent).toBe(
      "RAG de produção e recuperação avançada",
    );
    const guide = screen.getByTestId("fundamentals-guide");
    expect(guide.textContent).toContain("A pergunta chega ao acervo primeiro.");
    expect(guide.querySelector("h2")?.textContent).toBe(
      "Recupere antes de o modelo escrever",
    );
    expect(screen.getByTitle("YouTube video").getAttribute("src")).toBe(
      "https://www.youtube.com/embed/PtBrRagVid1",
    );
    expect(screen.getByTestId("fundamentals").querySelector("[data-testid='locale-switch']")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Menu da conta" }));
    const control = screen.getByTestId("locale-switch");
    expect(screen.getByTestId("studio-topbar").contains(control)).toBe(true);
    expect(screen.getAllByTestId("locale-switch")).toHaveLength(1);

    fireEvent.click(screen.getByTestId("locale-switch-en"));

    expect(localeCookie()).toBe("en");
    expect((await screen.findByTestId("fundamentals-goal")).textContent).toBe(
      "Production RAG & Advanced Retrieval",
    );
    const english = screen.getByTestId("fundamentals-guide");
    expect(english.textContent).toContain("The question hits the store first.");
    expect(english.textContent).not.toContain("A pergunta chega ao acervo primeiro.");
    expect(screen.getByTitle("YouTube video").getAttribute("src")).toBe(
      "https://www.youtube.com/embed/T-D1OfcDW1M",
    );
    expect(screen.getByTestId("fundamentals").querySelector("[data-testid='locale-switch']")).toBeNull();
    expect(
      vi.mocked(getFundamentalsGuide).mock.calls.every(([goalId]) => goalId === "rag-engineer"),
    ).toBe(true);
    expect(vi.mocked(getFundamentalsGuide).mock.calls.map(([, locale]) => locale)).toEqual([
      "pt-BR",
      "en",
    ]);
  });

  it("shows the first published guide when the address names a Goal with no edition", async () => {
    navigation.goalId = "llm-evals";
    vi.mocked(getFundamentalsGuide).mockImplementation(async (goalId, locale) => {
      if (goalId === "llm-evals") throw new Error("fundamentals guide not found");
      expect(goalId).toBe("rag-engineer");
      expect(locale).toBe("en");
      return {
        goal_id: "rag-engineer",
        locale: "en",
        body_markdown: GUIDE,
      };
    });

    render(<FundamentalsGuide />);

    const goals = await screen.findByTestId("fundamentals-goals");
    expect(
      Array.from(goals.querySelectorAll("a")).map((link) => ({
        text: link.textContent,
        href: link.getAttribute("href"),
      })),
    ).toEqual([
      {
        text: "Production RAG & Advanced Retrieval",
        href: "/fundamentals/rag-engineer",
      },
      { text: "Agent Engineering", href: "/fundamentals/agent-engineer" },
      { text: "Fine-Tuning & Alignment", href: "/fundamentals/fine-tuning" },
    ]);
    expect(goals.textContent).not.toContain("LLM Evaluation");
    expect(screen.getByTestId("fundamentals-goal").textContent).toBe(
      "Production RAG & Advanced Retrieval",
    );
    const guide = screen.getByTestId("fundamentals-guide");
    expect(guide.textContent).toContain("The question hits the store first.");
    const sections = screen.getByTestId("fundamentals-sections");
    expect(
      Array.from(sections.querySelectorAll("a")).map((link) => ({
        text: link.textContent,
        href: link.getAttribute("href"),
      })),
    ).toEqual([
      {
        text: "Retrieve before the model writes",
        href: "#retrieve-before-the-model-writes",
      },
      {
        text: "Watch the retrieval loop",
        href: "#watch-the-retrieval-loop",
      },
    ]);
    expect(screen.getByTestId("fundamentals").textContent?.trim().length).toBeGreaterThan(0);
  });
});
