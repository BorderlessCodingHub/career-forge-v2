import type { Machine } from "@/lib/studio-art";

/** The position of the dial where each example works. The rest of an example is copy. */
export const BENCH_TARGET: Record<Machine, number> = {
  "rag-engineer": 3,
  "agent-engineer": 2,
  "llm-evals": 4,
  "fine-tuning": 3,
};

export const BENCH_POSITIONS = [1, 2, 3, 4];

/** Where the dial starts, before she touches it. */
export const BENCH_START = 1;
