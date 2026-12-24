import type { JudgmentStance } from "@/lib/capstone-draft";

/** Per-line wording for the three stances; the stored value is the Capstone stance. */
export const checkupViews: Array<{ question: string; labels: Record<JudgmentStance, string>; example: string }> = [
  {
    question: "How spread out are Apple’s ways of getting paid?",
    labels: { strong: "Spread out", weak: "Concentrated", uncertain: "Not sure" },
    example: "e.g. Microsoft or Walmart",
  },
  {
    question: "For a business like this, is that a lot to keep?",
    labels: { strong: "High", weak: "Low", uncertain: "Not sure" },
    example: "e.g. Microsoft’s FY2026",
  },
  {
    question: "How closely does Apple’s profit turn into cash?",
    labels: { strong: "Closely", weak: "Loosely", uncertain: "Not sure" },
    example: "e.g. its net income that year",
  },
  {
    question: "How comfortable are the cash and securities against the borrowings?",
    labels: { strong: "Comfortable", weak: "Tight", uncertain: "Not sure" },
    example: "e.g. when the borrowings are due",
  },
  {
    question: "Do the earnings support the price you chose, or is it stretched?",
    labels: { strong: "Supported", weak: "Stretched", uncertain: "Not sure" },
    example: "e.g. another year’s EPS",
  },
];
