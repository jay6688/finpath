import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppNavigation } from "@/components/app-navigation";
import shellStyles from "@/components/app-shell.module.css";
import { DisplayPreferencesSync } from "@/components/display-preferences";
import { LearningProgressProvider } from "@/components/learning-progress-provider";
import { fontVariables } from "@/components/paper/fonts";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { displayPreferencesScript } from "@/lib/display-preferences";

import "@/styles/visual-system-v2.css";
import "./globals.css";
import "@/styles/theme.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://finpath-web.vercel.app"),
  title: {
    default: "FinPath",
    template: "%s · FinPath",
  },
  description: "Learn to read a company’s money in 15 short lessons, with real numbers from Apple, Microsoft and Walmart.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={fontVariables} data-theme="light" suppressHydrationWarning>
      <head>
        {/* Sets the theme and motion preference before first paint (no flash of the wrong theme). */}
        <script dangerouslySetInnerHTML={{ __html: displayPreferencesScript }} />
      </head>
      <body>
        <DisplayPreferencesSync />
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        <LearningProgressProvider>
          <SiteHeader />
          <main className={shellStyles.main} id="main-content" tabIndex={-1}>{children}</main>
          <SiteFooter />
          <AppNavigation variant="mobile" />
        </LearningProgressProvider>
      </body>
    </html>
  );
}
