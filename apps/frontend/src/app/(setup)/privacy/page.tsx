import type { Metadata } from "next";

import { PrivacyPage } from "@/components/privacy/PrivacyPage";

export const metadata: Metadata = {
  title: "Privacy · Career Forge",
  robots: { index: false, follow: false },
};

export default function PrivacyRoute() {
  return <PrivacyPage />;
}
