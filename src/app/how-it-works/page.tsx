import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export const metadata: Metadata = { title: "How it works" };

export default function Page() {
  return <PlaceholderPage href="/how-it-works" arrivesInPhase={6} />;
}
