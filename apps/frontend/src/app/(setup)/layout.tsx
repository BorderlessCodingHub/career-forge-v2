import type { ReactNode } from "react";

import { StudioArea } from "@/components/studio";

export default function SetupLayout({ children }: { children: ReactNode }) {
  return <StudioArea>{children}</StudioArea>;
}
