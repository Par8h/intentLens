import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/DemoBanner";
import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "IntentLens", template: "%s · IntentLens" },
  description:
    "Contextual targeting prototype: reads a page, labels intent and brand suitability, and shows the effect on auctions, deals and lift.",
};

// System fonts on purpose: no font download at build time, so builds work offline.
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col font-sans">
        <a href="#main" className="sr-only rounded-md bg-white px-3 py-2 text-sm font-medium text-accent focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 focus:ring-2 focus:ring-accent">
          Skip to content
        </a>
        <Nav />
        <DemoBanner />
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
