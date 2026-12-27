import { expect, it, vi } from "vitest";

import en from "../../messages/en.json";
import ptBR from "../../messages/pt-BR.json";

/** The component tests replace next-intl, so the counts are checked here for real. */
it.each([
  ["en", en, "within 1 day of", "within 30 days of", "2 messages · x"],
  ["pt-BR", ptBR, "em até 1 dia após", "em até 30 dias após", "2 mensagens · x"],
] as const)("counts days and messages (%s)", async (locale, messages, one, many, count) => {
  const { createTranslator } = await vi.importActual<typeof import("next-intl")>("next-intl");
  const t = createTranslator({ locale, messages: messages as typeof en });
  expect(t("accountDeletion.eraseTerm", { days: 1 })).toContain(one);
  expect(t("accountDeletion.eraseTerm", { days: 30 })).toContain(many);
  expect(t("conversations.detail", { count: 2, date: "x" })).toBe(count);
  expect(t("privacyControls.shareEvidence", { count: 1 })).toMatch(/1/);
  expect(t("accountDeletion.backupTerm", { days: 2 })).toMatch(/2 d/);
});
