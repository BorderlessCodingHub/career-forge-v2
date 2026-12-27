// @vitest-environment jsdom

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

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
  expect(screen.getAllByText("Practical challenge")).toHaveLength(2);
  expect(screen.queryByTestId("report-previous-history")).toBeNull();
});

it("tells finished activities from validated mastery", () => {
  render(<MentorReportView report={report} />);
  const [http, sql] = within(screen.getByTestId("report-skills")).getAllByRole("listitem");
  expect(http.textContent).toContain("0/3 activities done");
  expect(http.textContent).toContain("Validated · Review recommended · 90/100");
  expect(sql.textContent).toContain("3/3 activities done");
  expect(sql.textContent).toContain("Mastery not validated");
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
