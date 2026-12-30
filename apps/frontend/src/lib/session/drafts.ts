/** Messages she has not sent yet. Only in the memory of this tab: a reload drops them. */
const drafts = new Map<string, string>();
let owner: string | null = null;

export const readDraft = (conversation: string): string => drafts.get(conversation) ?? "";

export function keepDraft(conversation: string, text: string): void {
  if (text) drafts.set(conversation, text);
  else drafts.delete(conversation);
}

export const clearDrafts = (): void => drafts.clear();

/** Another account in the same tab does not see them. */
export function claimDrafts(account: string): void {
  if (owner !== account) clearDrafts();
  owner = account;
}
