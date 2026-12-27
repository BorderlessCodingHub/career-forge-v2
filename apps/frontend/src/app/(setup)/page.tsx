import { Suspense } from "react";

import { LandingRecoveryGate } from "@/components/recovery";
import { ProductEntryGate } from "@/components/auth";

export default function HomePage() {
  return (
    <ProductEntryGate>
      <Suspense>
        <LandingRecoveryGate />
      </Suspense>
    </ProductEntryGate>
  );
}
