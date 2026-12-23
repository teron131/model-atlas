/** Root document shell owns shared metadata and theme bootstrapping for every route. */

import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ThemeBootstrap } from "./shared/ThemeBootstrap";

import "./globals.css";

export const metadata: Metadata = {
  title: "Model Atlas",
  description: "Independent model rankings for Intelligence, Agentic capability, Speed, and Value.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    // The scroll attribute tells Next to open another page at its top at once; links within a page still glide.
    <html
      lang="en"
      data-model-atlas-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <ThemeBootstrap />
      </head>
      <body>{children}</body>
    </html>
  );
}
