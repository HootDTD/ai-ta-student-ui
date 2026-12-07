import type { Metadata } from "next";
import { Source_Serif_4, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "katex/dist/katex.min.css";
import "./styles/math.css";

import SessionRefresher from "@/components/SessionRefresher";

import { ThemeScript } from "@/components/shell/ThemeScript";
import { MotionRoot } from "@/components/shell/MotionRoot";
import { OwlFilterDefs } from "@/components/owl/OwlFilterDefs";

const serif = Source_Serif_4({ subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], display: "swap", variable: "--face-serif" });
const sans = Inter({ subsets: ["latin", "latin-ext", "greek"], style: ["normal", "italic"], axes: ["opsz"], display: "swap", variable: "--face-sans" });
const mono = JetBrains_Mono({ subsets: ["latin", "greek"], display: "swap", variable: "--face-mono" });

export const metadata: Metadata = {
  title: "Hoot - AI Teaching Assistant",
  description: "Course-aware AI assistant for students.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <head><ThemeScript /></head>
      <body className="antialiased">
        <SessionRefresher />
        <OwlFilterDefs />
        <MotionRoot>{children}</MotionRoot>
      </body>
    </html>
  );
}
