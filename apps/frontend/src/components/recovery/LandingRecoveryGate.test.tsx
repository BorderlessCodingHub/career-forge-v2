// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getMyProfile, getRoadmap, getStudyDesk, listForges, openForge } from "@/lib/api-client";
import type { RoadmapNode, StudyDesk } from "@/types/contracts";

import { LandingRecoveryGate } from "./LandingRecoveryGate";

const nav = vi.hoisted(() => ({ push: vi.fn(), search: "" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock("@/lib/api-client", () => ({
  listForges: vi.fn(),
  getMyProfile: vi.fn(),
  getRoadmap: vi.fn(),
  getStudyDesk: vi.fn(),
  openForge: vi.fn(),
  startForgeRunFromProfile: vi.fn(),
}));

function node(id: string, extra: Partial<RoadmapNode> = {}): RoadmapNode {
  return {
    node_id: id,
    title: id,
    category: "core",
    description: "",
    icon: "",
    side: "left",
    sort_order: 0,
    prerequisites: [],
    outcomes: [],
    rubric: [],
    status: "bloqueado",
    mastery_score: 0,
    tasks: [],
    references: [],
    checklist_completed: 0,
    checklist_total: 4,
    ...extra,
  };
}

const TOOLS = node("tools", {
  title: "Tool use",
  description: "Call a tool and check its answer.",
  status: "em_estudo",
  checklist_completed: 2,
});

function trail(goal: string, active: boolean) {
  return {
    public_id: `trail-${goal}`,
    goal_id: goal,
    title: `Roadmap · ${goal}`,
    is_active: active,
    created_at: "2026-10-10T00:00:00Z",
    graph_run_id: `run-${goal}`,
    skills: 3,
    validated: 1,
    study_pct: 50,
    last_milestone: { node_id: "start", title: "Start", validated_at: "2026-10-12T00:00:00Z" },
  };
}

function returning(trails = [trail("rag-engineer", false), trail("agent-engineer", true)]) {
  vi.mocked(listForges).mockResolvedValue({ items: trails });
  vi.mocked(getMyProfile).mockResolvedValue({ has_diagnosis: true } as Awaited<
    ReturnType<typeof getMyProfile>
  >);
  vi.mocked(getRoadmap).mockResolvedValue({
    roadmap_id: "r1",
    track: { id: "agent", title: "Agents" } as never,
    categories: [],
    nodes: [node("start", { status: "aprovado", checklist_completed: 4 }), TOOLS, node("plan", { title: "Planning" })],
    recommendation: { node_id: "plan", reason: "start", prerequisites: [] },
  });
  vi.mocked(getStudyDesk).mockResolvedValue({
    roadmap_id: "r1",
    roadmap_title: "Agents",
    active: true,
    node: TOOLS,
    position: { section: "practice", focus: false },
    chapters: [],
  } as StudyDesk);
}

beforeEach(() => {
  nav.search = "";
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Início", () => {
  it("goes on with the study of the active trail", async () => {
    returning();
    render(<LandingRecoveryGate />);

    expect(await screen.findByRole("heading", { name: "Tool use" })).toBeTruthy();
    expect(screen.getByText("Active roadmap / Agent Engineering")).toBeTruthy();
    const go = screen.getByRole("link", { name: "Continue studying" });
    expect(go.getAttribute("href")).toBe("/study?node=tools&roadmap=r1");
    expect(screen.getByRole("link", { name: "See the map" }).getAttribute("href")).toBe("/roadmap");
  });

  it("greets her by the name she gave and shows the last milestone", async () => {
    returning();
    vi.mocked(getMyProfile).mockResolvedValue({ display_name: "Ana Ribeiro" } as never);
    render(<LandingRecoveryGate />);
    expect(await screen.findByRole("heading", { name: "Hello, Ana" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Start" })).toBeTruthy();
    expect(screen.getByText(/October 12, 2026/)).toBeTruthy();
  });

  it("counts mastery apart from study", async () => {
    returning();
    render(<LandingRecoveryGate />);
    const mastery = await screen.findByRole("progressbar", { name: "Skills validated" });
    expect(mastery.getAttribute("aria-valuenow")).toBe("1");
    expect(mastery.getAttribute("aria-valuemax")).toBe("3");
    expect(
      screen.getByRole("progressbar", { name: "Activities done" }).getAttribute("aria-valuenow"),
    ).toBe("50");
  });

  it("names the recommendation when it is not what she is studying", async () => {
    returning();
    render(<LandingRecoveryGate />);
    expect(await screen.findByRole("heading", { name: "Planning" })).toBeTruthy();
    expect(screen.getByText("Recommendation")).toBeTruthy();
  });

  it("opens the last trail when none is active", async () => {
    returning([trail("rag-engineer", false)]);
    render(<LandingRecoveryGate />);
    fireEvent.click(await screen.findByRole("button", { name: "Open roadmap" }));
    await waitFor(() => expect(openForge).toHaveBeenCalledWith("trail-rag-engineer"));
    expect(getStudyDesk).not.toHaveBeenCalled();
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/roadmap"));
  });

  it("still opens the trail when the study desk does not answer", async () => {
    returning();
    vi.mocked(getStudyDesk).mockRejectedValue(new Error("down"));
    vi.mocked(getRoadmap).mockRejectedValue(new Error("down"));
    render(<LandingRecoveryGate />);
    expect(await screen.findByRole("button", { name: "Open roadmap" })).toBeTruthy();
  });

  it("tries again when her trails do not load", async () => {
    returning();
    vi.mocked(listForges).mockRejectedValueOnce(new Error("down"));
    render(<LandingRecoveryGate />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Tool use" })).toBeTruthy();
  });

  it("starts a new trail from her specialization", async () => {
    returning();
    render(<LandingRecoveryGate />);
    fireEvent.click(await screen.findByRole("button", { name: "New roadmap" }));
    expect(nav.push).toHaveBeenCalledWith("/?new=1");
    cleanup();

    nav.search = "new=1";
    render(<LandingRecoveryGate />);
    const goal = await screen.findByTestId("goal-agent-engineer");
    await waitFor(() => expect(goal.getAttribute("aria-pressed")).toBe("true"));
  });

  it("asks a newcomer for a goal", async () => {
    vi.mocked(listForges).mockResolvedValue({ items: [] });
    vi.mocked(getMyProfile).mockResolvedValue({ has_diagnosis: false } as Awaited<
      ReturnType<typeof getMyProfile>
    >);
    render(<LandingRecoveryGate />);
    expect(await screen.findByTestId("bench")).toBeTruthy();
  });
});
