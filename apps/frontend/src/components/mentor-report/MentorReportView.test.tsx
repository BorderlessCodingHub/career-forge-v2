// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import type { MentorReportResponse, MentorReportValidationEntry } from "@/types/contracts";

import { MentorReportView } from "./MentorReportView";

afterEach(cleanup);

const attempt = (id: string, score: number): MentorReportValidationEntry => ({
  attempt_id: id,
  node_id: "http",
  node_title: "HTTP",
  modality: "challenge",
  score,
  status: score >= 70 ? "aprovado" : "revisar",
  criteria: [{ criterion: "Tests it", score, feedback: "" }],
  strengths: [],
  gaps: [],
  mentor_summary: "",
  recommended_intervention: "",
});

const report: MentorReportResponse = {
  user_id: "u",
  display_name: "Ana",
  goal: "rag-engineer",
  track_title: "RAG",
  profile_label: "Dev",
  learner_gaps: [],
  skills: [
    {
      node_id: "http",
      node_title: "HTTP",
      validated: true,
      mastery_score: 90,
      review_recommended: true,
      activities_completed: 0,
      activities_total: 3,
    },
    {
      node_id: "sql",
      node_title: "SQL",
      validated: false,
      mastery_score: 0,
      review_recommended: false,
      activities_completed: 3,
      activities_total: 3,
    },
  ],
  validations: [attempt("1", 55), attempt("2", 55)],
};

it("keeps every attempt, even with equal grades", () => {
  render(<MentorReportView report={report} />);
  expect(screen.getAllByTestId("mentor-report-entry-http")).toHaveLength(2);
  const skill = within(screen.getByTestId("report-skill-http"));
  expect(skill.getAllByText(/Practical challenge/)).toHaveLength(2);
  expect(screen.queryByTestId("report-previous-history")).toBeNull();
});

it("tells finished activities from validated mastery", () => {
  render(<MentorReportView report={report} />);
  const http = screen.getByTestId("report-skill-http");
  const sql = screen.getByTestId("report-skill-sql");
  expect(http.textContent).toContain("0 of 3 activities");
  expect(http.textContent).toContain("Validated · Review");
  expect(http.textContent).toContain("90 / 100");
  expect(sql.textContent).toContain("3 of 3 activities");
  expect(sql.textContent).toContain("Not validated");
  expect(sql.textContent).toContain("— / 100");
});

it("sets apart history that fits more than one trail", () => {
  render(
    <MentorReportView
      report={{
        ...report,
        previous_history: [{ ...attempt("0", 88), modality: null }],
        previous_gaps: [{ node_id: "http", node_title: "HTTP", concept: "Timeouts" }],
      }}
    />,
  );
  const previous = screen.getByTestId("report-previous-history");
  expect(previous.textContent).toContain("88/100");
  expect(previous.textContent).toContain("Timeouts");
});

it("shows the newest attempt first and the first pass as the milestone", () => {
  render(
    <MentorReportView
      report={{
        ...report,
        validations: [
          { ...attempt("1", 75), validated_at: "2026-11-01T10:00:00Z" },
          { ...attempt("2", 95), validated_at: "2026-11-09T10:00:00Z" },
          { ...attempt("3", 40), validated_at: "2026-11-20T10:00:00Z" },
        ],
      }}
    />,
  );
  const grades = screen.getAllByTestId("mentor-report-entry-http").map((item) => item.querySelector("summary > span")?.textContent);
  expect(grades).toEqual(["40/100 Needs review", "95/100 Passed", "75/100 Passed"]);
  expect(screen.getByTestId("report-milestones").textContent).toContain("75/100");
});

it("does not hide an attempt on a skill that left the roadmap", () => {
  render(
    <MentorReportView report={{ ...report, validations: [{ ...attempt("9", 81), node_id: "gone", node_title: "Gone" }] }} />,
  );
  expect(screen.getByTestId("report-other-attempts").textContent).toContain("81/100");
});

it("tells work that did not load from no work, and an empty profile from a sample one", () => {
  const retry = vi.fn();
  const { rerender } = render(<MentorReportView report={report} evidence="failed" onRetry={retry} />);
  const works = () => screen.getByTestId("report-works");
  expect(within(works()).getByRole("alert").textContent).toContain("Could not load");
  fireEvent.click(within(works()).getByRole("button"));
  expect(retry).toHaveBeenCalled();
  rerender(<MentorReportView report={{ ...report, display_name: "", goal: "", profile_label: "" }} evidence={[]} />);
  expect(works().textContent).toContain("Save evidence");
  expect(screen.queryByTestId("report-profile")).toBeNull();
});
