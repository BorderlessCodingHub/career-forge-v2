import type { Metadata } from "next";

import { PreferencesPage } from "@/components/account/PreferencesPage";

export const metadata: Metadata = {
  title: "Preferences · Career Forge",
  robots: { index: false, follow: false },
};

export default function PreferencesRoute() {
  return <PreferencesPage />;
}
