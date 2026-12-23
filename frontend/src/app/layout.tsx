import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { SessionProvider } from "@/lib/session";
import "./globals.css";

const hanken = localFont({
  variable: "--font-hanken",
  src: [
    { path: "../fonts/hanken-grotesk-400.woff2", weight: "400" },
    { path: "../fonts/hanken-grotesk-500.woff2", weight: "500" },
    { path: "../fonts/hanken-grotesk-600.woff2", weight: "600" },
    { path: "../fonts/hanken-grotesk-700.woff2", weight: "700" },
  ],
});
const stix = localFont({
  variable: "--font-stix",
  preload: false,
  src: [
    { path: "../fonts/stix-two-text-400.woff2", weight: "400" },
    { path: "../fonts/stix-two-text-600.woff2", weight: "600" },
  ],
});
const jetbrains = localFont({
  variable: "--font-jetbrains",
  preload: false,
  src: [
    { path: "../fonts/jetbrains-mono-400.woff2", weight: "400" },
    { path: "../fonts/jetbrains-mono-500.woff2", weight: "500" },
  ],
});

export const metadata: Metadata = {
  title: { default: "Texume: paste your story, get a resume", template: "%s | Texume" },
  description:
    "Paste your history once. AI sorts it into sections, and you fill any LaTeX resume template from them.",
};

export const viewport: Viewport = { themeColor: "#EDE7D9" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${stix.variable} ${jetbrains.variable}`}>
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
