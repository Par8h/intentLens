import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export const metadata: Metadata = { title: "Deal builder" };

export default function Page() {
  return <PlaceholderPage href="/deals" arrivesInPhase={5} />;
}
