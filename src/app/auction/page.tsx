import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/PlaceholderPage";

export const metadata: Metadata = { title: "Auction simulator" };

export default function Page() {
  return <PlaceholderPage href="/auction" arrivesInPhase={4} />;
}
