import type { Metadata } from "next";

import { SubscriptionPage } from "@/components/account/SubscriptionPage";

export const metadata: Metadata = {
  title: "Subscription · Career Forge",
  robots: { index: false, follow: false },
};

export default function SubscriptionRoute() {
  return <SubscriptionPage />;
}
