// FinPath's type, declared once for the whole app. Besley is for headings and
// the sentence you can now say, Atkinson Hyperlegible for reading, its Mono for
// everything printed on paper, and Patrick Hand only for the learner's own notes.
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Besley, Patrick_Hand } from "next/font/google";

const besley = Besley({ subsets: ["latin"], weight: "600", variable: "--c-display", display: "swap" });
const body = Atkinson_Hyperlegible_Next({ subsets: ["latin"], variable: "--c-body", display: "swap" });
const mono = Atkinson_Hyperlegible_Mono({ subsets: ["latin"], variable: "--c-num", display: "swap" });
const hand = Patrick_Hand({ subsets: ["latin"], weight: "400", variable: "--c-hand", display: "swap", preload: false });

export const fontVariables = [besley, body, mono, hand].map((font) => font.variable).join(" ");
