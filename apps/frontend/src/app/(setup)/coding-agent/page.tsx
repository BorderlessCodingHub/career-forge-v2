import type { Metadata } from "next";

import { CodingAgentPage } from "@/components/coding-agent/CodingAgentPage";

export const metadata: Metadata = {
  title: "Coding agent · Career Forge",
  robots: { index: false, follow: false },
};

export default function CodingAgentRoute() {
  return <CodingAgentPage />;
}
