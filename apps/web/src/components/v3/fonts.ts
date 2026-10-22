// FinPath V3 fonts, declared once for the whole app. Syne is for titles only;
// every number uses Inter Tight with tabular figures; Manrope is body text.
import { Inter_Tight, Manrope, Syne } from "next/font/google";

export const syne = Syne({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--c-display", display: "swap" });
export const manrope = Manrope({ subsets: ["latin"], variable: "--c-body", display: "swap" });
export const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--c-num", display: "swap" });
