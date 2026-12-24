// Reviewed teaching text for lessons 6-8, one set per company and filing. Text
// only: every amount on screen comes from the API. A company without a set here
// gets no lesson, never another company's words.
import type {
  CashFlowSectionId,
  CashFlowStatementLineId,
} from "@/lib/api";
import type { CashReconciliationGroupId } from "@/lib/cash-flow-profiles";

import aaplFree from "./aapl-free-cash-flow-fy2026.json";
import aaplActivity from "./aapl-investing-financing-fy2026.json";
import aaplOperating from "./aapl-operating-cash-flow-fy2026.json";
import msftFree from "./msft-free-cash-flow-fy2026.json";
import msftActivity from "./msft-investing-financing-fy2026.json";
import msftOperating from "./msft-operating-cash-flow-fy2026.json";

export type LineCopy = { reportedLabel: string; helper: string };
export type GroupCopy = { label: string; explanation: string };

type Shared = {
  ticker: string;
  fiscalYear: number;
  startDate: string;
  endDate: string;
  form: string;
  filedAt: string;
  accession: string;
  title: string;
  introduction: string;
  /** Only this company's own lines. */
  lines: Partial<Record<CashFlowStatementLineId, LineCopy>>;
  sources: Array<{ title: string; url: string }>;
};

type Choices = {
  prompt: string;
  hint: string;
  supportedChoiceId: string;
  choices: Array<{ id: string; label: string }>;
  supportedFeedback: string;
};

export type OperatingCashContent = Shared & {
  boundary: string;
  gapExplanation: string;
  groups: Partial<Record<CashReconciliationGroupId, GroupCopy>>;
  finalQuestion: Choices & { netIncomeFeedback: string; cashBalanceFeedback: string };
  limitation: string;
  verification: { statementName: string; location: string; unitNote: string; displayNote: string };
};

export type CashActivityContent = Shared & {
  /** What the filing's beginning and ending balances include. */
  cashBalanceScope: string;
  activityDescriptions: Record<CashFlowSectionId, string>;
  signBoundary: string;
  presentationBoundary: string;
  fxBoundary: string;
  remainingBoundary: string;
  finalQuestion: Choices & { unsupportedFeedback: string };
  verification: { statementName: string; location: string; unitNote: string };
};

export type FreeCashContent = Shared & {
  definition: string;
  freeNameBoundary: string;
  definitionBoundary: string;
  question: Choices & { unsupportedFeedback: string };
  limitation: string;
  verification: { statementName: string; location: string; unitNote: string };
};

export type CashLessonContent = {
  operating: OperatingCashContent;
  activity: CashActivityContent;
  free: FreeCashContent;
};

const contents: Record<string, CashLessonContent> = {
  AAPL: { operating: aaplOperating, activity: aaplActivity, free: aaplFree },
  MSFT: { operating: msftOperating, activity: msftActivity, free: msftFree },
};

export function cashLessonContent(ticker: string): CashLessonContent {
  if (!Object.hasOwn(contents, ticker)) {
    throw new Error(`No reviewed cash flow lesson is available for ${ticker}.`);
  }
  return contents[ticker];
}

/** The reviewed text for one line; a line without any is an error, not a blank. */
export function lineCopyFor(content: Shared, id: CashFlowStatementLineId): LineCopy {
  const copy = content.lines[id];
  if (!copy) throw new Error(`No reviewed label for ${id} in ${content.ticker}'s cash flow lesson.`);
  return copy;
}
