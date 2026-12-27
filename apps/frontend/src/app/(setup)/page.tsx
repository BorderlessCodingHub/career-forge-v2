import { Suspense } from "react";

import { HomeEntry } from "@/components/recovery";

export default function HomePage() {
  return (
    <Suspense>
      <HomeEntry />
    </Suspense>
  );
}
