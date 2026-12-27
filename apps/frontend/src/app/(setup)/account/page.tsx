import type { Metadata } from "next";

import { AccountPage } from "@/components/account/AccountPage";

export const metadata: Metadata = {
  title: "Account · Career Forge",
  robots: { index: false, follow: false },
};

export default function AccountRoute() {
  return <AccountPage />;
}
