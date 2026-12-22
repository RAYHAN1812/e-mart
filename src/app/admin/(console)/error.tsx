"use client";

import { ProblemPage } from "@/components/problem-page";

export default function AdminError(props: { error: unknown; retry: () => void }) {
  return <ProblemPage {...props} home="/admin" homeLabel="Go to the dashboard" />;
}
