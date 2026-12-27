"use client";

import { Suspense } from "react";

import { ProductEntryGate } from "@/components/auth";

import StudyDeskContent from "./StudyDeskContent";

export default function StudyPage() {
  return (
    <ProductEntryGate>
      <Suspense fallback={null}>
        <StudyDeskContent />
      </Suspense>
    </ProductEntryGate>
  );
}
