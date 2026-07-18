import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppProviders } from "@/components/providers/AppProviders";

import "@/app/globals.css";

export const metadata: Metadata = {
  title: "QueryForge Workbench",
  description: "Safe dynamic query builder and execution engine built for backend engineering practice."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
