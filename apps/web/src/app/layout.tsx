import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { AppNavigation } from "@/components/app-navigation";
import { DisplayMenu } from "@/components/display-menu";
import { DisplayPreferencesSync } from "@/components/display-preferences";
import shellStyles from "@/components/app-shell.module.css";
import { LearningProgressProvider } from "@/components/learning-progress-provider";
import { interTight, manrope, syne } from "@/components/v3/fonts";
import { displayPreferencesScript } from "@/lib/display-preferences";

import "@/styles/visual-system-v2.css";
import "./globals.css";
import "@/styles/theme.css";

export const metadata: Metadata = {
  title: {
    default: "FinPath",
    template: "%s · FinPath",
  },
  description: "Understand money and investing through real companies and clear explanations.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${syne.variable} ${manrope.variable} ${interTight.variable}`}
      data-theme="light"
      suppressHydrationWarning
    >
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
          <header className={shellStyles.header}>
            <div className={shellStyles.headerInner}>
              <Link className={shellStyles.brand} href="/" aria-label="FinPath home">
                <span>FINPATH</span>
              </Link>
              <AppNavigation variant="desktop" />
              <DisplayMenu />
            </div>
          </header>
          <main className={shellStyles.main} id="main-content" tabIndex={-1}>{children}</main>
          <AppNavigation variant="mobile" />
        </LearningProgressProvider>
      </body>
    </html>
  );
}
