import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import { SIDEBAR_INIT_SCRIPT } from "@/lib/sidebar";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "My Finance",
    template: "%s · My Finance",
  },
  description:
    "A calm, clear workspace for tracking your income, expenses and balance.",
};

export const viewport: Viewport = {
  themeColor: "#F8FAFC",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full">
        {/* Pre-paint sidebar geometry; see SIDEBAR_INIT_SCRIPT in src/lib/sidebar.ts. */}
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_INIT_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
