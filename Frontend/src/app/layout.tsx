import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: {
    default: "StagePass — Tiket Musik & Festival",
    template: "%s | StagePass",
  },
  description:
    "Temukan tiket konser dan festival musik resmi di StagePass.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
