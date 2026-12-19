import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export const metadata: Metadata = { title: "Experiment" };

export default function Page() {
  return <PlaceholderPage href="/experiment" arrivesInPhase={5} />;
}
