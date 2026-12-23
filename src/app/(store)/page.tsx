import type { Metadata } from "next";
import { HomePage } from "@/components/store/home-page";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Page() {
  return <HomePage />;
}
