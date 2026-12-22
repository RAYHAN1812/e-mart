"use client";

import { ProblemPage } from "@/components/problem-page";

export default function StoreError(props: { error: unknown; retry: () => void }) {
  return <ProblemPage {...props} home="/" homeLabel="Go to homepage" />;
}
