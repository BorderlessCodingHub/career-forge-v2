// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import * as api from "@/lib/api-client";
import { initialsOf } from "@/lib/initials";
import type { BillingSummary, MeProfileResponse, PrivacySettings } from "@/types/contracts";

import { AccountPage } from "./AccountPage";
import { PreferencesPage } from "./PreferencesPage";
import { formatMoney, SubscriptionPage } from "./SubscriptionPage";

vi.mock("@/components/auth/ProductEntryGate", () => ({
  ProductEntryGate: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => "/account" }));
vi.mock("@/lib/use-email-identity", () => ({ useEmailIdentity: () => true }));
vi.mock("@/lib/api-client", () => ({
  getMyProfile: vi.fn(),
  getPrivacySettings: vi.fn(),
  getBillingSummary: vi.fn(),
  getIdentityMode: vi.fn(async () => ({ method: "email_otp" })),
  listLearnerAgentCredentials: vi.fn(async () => [{ id: "a", name: "Cursor", created_at: "2026-12-01T00:00:00Z" }]),
  requestCareerForgePasswordReset: vi.fn(async () => undefined),
  updateMyProfile: vi.fn(async () => ({})),
  updateStudyReminders: vi.fn(async () => ({})),
  startBillingCheckout: vi.fn(),
  startBillingPortal: vi.fn(),
  updateMyLocale: vi.fn(),
}));

const profile = {
  display_name: "Ana Ribeiro",
  email: "ana@example.com",
  has_diagnosis: true,
  diagnosis: { strengths: ["Python", "SQL"] },
  intake: { goal_id: "rag-engineer", motivation: "Ship RAG", years_xp: "1-3", weekly_hours: 6 },
} as unknown as MeProfileResponse;
const privacy = {
  study_reminders: false, reminder_schedule: null,
  deletion_requested_at: null, deletion_completed_at: null,
} as PrivacySettings;
const free: BillingSummary = {
  plan: "free", used: 0, limit: 1, can_create: true, checkout_available: false, portal_available: false,
  price: null, subscription: null, receipts: [], payment_data_failed: false,
};

beforeEach(() => {
  vi.mocked(api.getMyProfile).mockResolvedValue(profile);
  vi.mocked(api.getPrivacySettings).mockResolvedValue(privacy);
  vi.mocked(api.getBillingSummary).mockResolvedValue(free);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const paths = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

it("gathers the account, the language and sign out", async () => {
  render(<AccountPage />);
  expect(await screen.findByRole("heading", { name: "Ana Ribeiro" })).toBeTruthy();
  expect(await screen.findByText("6 h a week · Reminders off")).toBeTruthy();
  expect(await screen.findByText(/authorized connection/)).toBeTruthy();
  expect(paths()).toEqual([
    "/account/subscription", "/account/preferences", "/forges", "/coding-agent", "/privacy",
    "/feedback?from=%2Faccount",
  ]);
  expect(screen.getByTestId("locale-switch")).toBeTruthy();
  expect(screen.getByTestId("sign-out-button")).toBeTruthy();
  // Without passwords there is nothing to change.
  expect(screen.queryByRole("button", { name: "Send link" })).toBeNull();
});

it("keeps the rest when the plan fails, and sends the password link only when asked", async () => {
  vi.mocked(api.getBillingSummary).mockRejectedValue(new Error("down"));
  vi.mocked(api.getIdentityMode).mockResolvedValueOnce({ method: "borderless_password" } as never);
  render(<AccountPage />);
  expect((await screen.findByRole("alert")).textContent).toBe("Could not load your plan.");
  const send = await screen.findByRole("button", { name: "Send link" });
  expect(api.requestCareerForgePasswordReset).not.toHaveBeenCalled();
  fireEvent.click(send);
  expect(await screen.findByText(/the link arrives by email/)).toBeTruthy();
  expect(api.requestCareerForgePasswordReset).toHaveBeenCalledWith("ana@example.com");
});

it("saves the profile and the days without turning reminders on by itself", async () => {
  render(<PreferencesPage />);
  fireEvent.change(await screen.findByTestId("preferences-name"), { target: { value: " Ana R. " } });
  expect(screen.queryByLabelText("From")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friday" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Monday" }));
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "20:15" } });
  fireEvent.click(screen.getByTestId("preferences-save"));
  expect(await screen.findByText("Preferences saved.")).toBeTruthy();
  // Only what she changed: another tab may have saved the rest.
  expect(api.updateMyProfile).toHaveBeenCalledWith({ display_name: "Ana R." });
  expect(api.updateStudyReminders).toHaveBeenCalledWith({
    reminder_schedule: {
      days: [0, 4], time: "20:15", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  });
  fireEvent.click(screen.getByTestId("preferences-remind"));
  fireEvent.click(screen.getByTestId("preferences-save"));
  await waitFor(() => expect(api.updateStudyReminders).toHaveBeenLastCalledWith({ study_reminders: true }));
  expect(api.updateMyProfile).toHaveBeenCalledTimes(1);
});

it("does not touch the reminders when she changes only the hours", async () => {
  render(<PreferencesPage />);
  fireEvent.change(await screen.findByTestId("preferences-aim"), { target: { value: "Ship agents" } });
  fireEvent.click(screen.getByTestId("preferences-save"));
  expect(await screen.findByText("Preferences saved.")).toBeTruthy();
  expect(api.updateMyProfile).toHaveBeenCalledWith({ motivation: "Ship agents" });
  expect(api.updateStudyReminders).not.toHaveBeenCalled();
});

it("does not say saved for a blank field, nor for a change made while saving", async () => {
  let finish: () => void = () => undefined;
  vi.mocked(api.updateMyProfile).mockImplementationOnce(
    () => new Promise((resolve) => { finish = () => resolve({} as never); }),
  );
  render(<PreferencesPage />);
  const aim = await screen.findByTestId("preferences-aim");
  fireEvent.change(aim, { target: { value: "   " } });
  fireEvent.click(screen.getByTestId("preferences-save"));
  expect((await screen.findByRole("alert")).textContent).toContain("cannot be blank");
  expect(api.updateMyProfile).not.toHaveBeenCalled();

  fireEvent.change(aim, { target: { value: "Ship agents" } });
  fireEvent.click(screen.getByTestId("preferences-save"));
  await waitFor(() => expect(api.updateMyProfile).toHaveBeenCalled());
  expect((aim.closest("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
  finish();
  expect(await screen.findByText("Preferences saved.")).toBeTruthy();
  expect((aim.closest("fieldset") as HTMLFieldSetElement).disabled).toBe(false);
});

it("keeps the saved timezone while she does not change the time", async () => {
  const schedule = { days: [2], time: "19:00:00", timezone: "Asia/Tokyo" };
  vi.mocked(api.getPrivacySettings).mockResolvedValue({ ...privacy, study_reminders: true, reminder_schedule: schedule });
  render(<PreferencesPage />);
  expect(await screen.findByText("Time in Asia/Tokyo.")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friday" }));
  expect(screen.queryByText("Time in Asia/Tokyo.")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friday" }));
  fireEvent.click(screen.getByTestId("preferences-save"));
  expect(await screen.findByText("Preferences saved.")).toBeTruthy();
  expect(api.updateStudyReminders).not.toHaveBeenCalled();
});

it("offers only the name before a diagnosis, and says when saving fails", async () => {
  vi.mocked(api.getMyProfile).mockResolvedValue({
    ...profile, display_name: null, has_diagnosis: false, diagnosis: null, intake: null,
  });
  vi.mocked(api.updateStudyReminders).mockRejectedValueOnce(new Error("down"));
  render(<PreferencesPage />);
  expect(await screen.findByText(/after your first diagnosis/)).toBeTruthy();
  expect(screen.queryByTestId("preferences-aim")).toBeNull();
  fireEvent.click(screen.getByTestId("preferences-remind"));
  fireEvent.click(screen.getByTestId("preferences-save"));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not save everything");
  expect(api.updateMyProfile).not.toHaveBeenCalled();
});

it.each<[string, Partial<BillingSummary>, string, string | null]>([
  ["free", {}, "Your first roadmap is free", "Create roadmap"],
  ["spent", { used: 1 }, "Individual", null],
  ["BASE", { plan: "base", used: 1, limit: 2 }, "Access through Borderless", "Create roadmap"],
  ["BASE full", { plan: "base", used: 2, limit: 2 }, "Access through Borderless", null],
])("explains the plan of %s", async (_name, change, heading, action) => {
  vi.mocked(api.getBillingSummary).mockResolvedValue({ ...free, ...change });
  render(<SubscriptionPage />);
  expect(await screen.findByRole("heading", { name: heading })).toBeTruthy();
  const create = screen.queryByRole("link", { name: "Create roadmap" });
  expect(create?.textContent ?? null).toBe(action);
  // No price is made up when Stripe gave none.
  expect(document.body.textContent).not.toContain("$");
});

it("shows a subscriber the renewal and opens Stripe to update or cancel", async () => {
  vi.mocked(api.getBillingSummary).mockResolvedValue({
    ...free, plan: "individual", used: 1, limit: null, portal_available: true,
    price: { amount: 700, currency: "usd", interval: "month" },
    subscription: { status: "active", renews_at: "2027-01-20T12:00:00Z", ends_at: null, card_last4: "4242" },
    receipts: [{ paid_at: "2026-12-20T12:00:00Z", amount: 700, currency: "usd", url: "https://invoice.stripe.com/i/1" }],
  });
  vi.mocked(api.startBillingPortal).mockRejectedValue(new Error("down"));
  render(<SubscriptionPage />);
  expect(await screen.findByText("Ends in 4242")).toBeTruthy();
  expect(screen.getByText("Jan 20, 2027")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open receipt" }).getAttribute("href")).toContain("invoice.stripe.com");
  fireEvent.click(screen.getByRole("button", { name: "Cancel subscription" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Could not open the Stripe page");
  fireEvent.click(screen.getByRole("button", { name: "Update" }));
  await waitFor(() => expect(vi.mocked(api.startBillingPortal).mock.calls).toEqual([["cancel"], ["card"]]));
});

it("lets a member who still pays cancel", async () => {
  vi.mocked(api.getBillingSummary).mockResolvedValue({
    ...free, plan: "base", limit: 2, portal_available: true,
    subscription: { status: "active", renews_at: "2027-01-20T12:00:00Z", ends_at: null, card_last4: "4242" },
  });
  render(<SubscriptionPage />);
  expect(await screen.findByText(/the paid subscription is still active/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Create roadmap" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Cancel subscription" })).toBeTruthy();
});

it("does not offer to cancel twice", async () => {
  vi.mocked(api.getBillingSummary).mockResolvedValue({
    ...free, plan: "individual", limit: null, portal_available: true,
    subscription: { status: "active", renews_at: null, ends_at: "2027-01-20T12:00:00Z", card_last4: null },
  });
  render(<SubscriptionPage />);
  const row = (await screen.findByText("Subscription ends on")).closest(".ac-row") as HTMLElement;
  expect(within(row).getByText("Jan 20, 2027")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel subscription" })).toBeNull();
});

it("writes money and initials", () => {
  expect(formatMoney({ amount: 700, currency: "usd" }, "en")).toBe("$7");
  expect(formatMoney({ amount: 750, currency: "usd" }, "en")).toBe("$7.50");
  expect(formatMoney({ amount: 700, currency: "jpy" }, "en")).toBe("¥700");
  expect(initialsOf({ display_name: "ana maria ribeiro" })).toBe("AR");
  expect(initialsOf({ display_name: null, email: "zoe@example.com" })).toBe("Z");
  expect(initialsOf(null)).toBe("");
});

it("says when the profile did not load, instead of showing an empty one", async () => {
  vi.mocked(api.getMyProfile).mockRejectedValueOnce(new Error("down"));
  render(<AccountPage />);
  expect((await screen.findByRole("alert")).textContent).toContain("Could not load your profile");
  expect(screen.queryByText("Your name")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Ana Ribeiro" })).toBeTruthy();
});
