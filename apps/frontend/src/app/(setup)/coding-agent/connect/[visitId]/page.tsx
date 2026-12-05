import type { Metadata } from "next";

import { CodingAgentConnectPage } from "@/components/coding-agent/CodingAgentConnectPage";

export const metadata: Metadata = {
  title: "Allow a Coding agent · Career Forge",
  robots: { index: false, follow: false },
};

export default function CodingAgentConnectRoute({
  params,
}: {
  params: { visitId: string };
}) {
  return <CodingAgentConnectPage visitId={params.visitId} />;
}
