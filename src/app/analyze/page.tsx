import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export const metadata: Metadata = { title: "Page analyzer" };

export default function Page() {
  return <PlaceholderPage href="/analyze" arrivesInPhase={4} />;
}
