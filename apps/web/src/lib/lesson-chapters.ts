import {
  getLesson,
  type ConceptId,
  type LessonDefinition,
} from "./lesson-catalog.ts";

export type LessonChapterTone =
  | "jade"
  | "coral"
  | "cobalt"
  | "amber"
  | "violet"
  | "ink";

type LessonChapterDefinition = {
  id: string;
  title: string;
  purpose: string;
  objectLabel: string;
  tone: LessonChapterTone;
  lessonIds: readonly ConceptId[];
};

export type LessonChapter = Omit<LessonChapterDefinition, "lessonIds"> & {
  lessons: readonly LessonDefinition[];
};

// The five parts of the V3 curriculum (each fills one checkup line), plus the
// finishing lesson. Titles are the part questions.
const chapterDefinitions = [
  {
    id: "part-1-how-it-makes-money",
    title: "How does it make money?",
    purpose: "See what the company sells and who pays, then how much came in and whether that grew.",
    objectLabel: "Part 1",
    tone: "jade",
    lessonIds: ["business-model", "revenue", "revenue-growth"],
  },
  {
    id: "part-2-how-much-it-earns",
    title: "How much does it earn?",
    purpose: "Follow Revenue down to Net Income and put it on a $100 scale.",
    objectLabel: "Part 2",
    tone: "coral",
    lessonIds: ["profit", "net-profit-margin"],
  },
  {
    id: "part-3-profit-and-cash",
    title: "Does its profit show up as cash?",
    purpose: "Trace how operating, investing and financing activity changes cash.",
    objectLabel: "Part 3",
    tone: "cobalt",
    lessonIds: ["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"],
  },
  {
    id: "part-4-own-and-owe",
    title: "What does it own, and what does it owe?",
    purpose: "Read what the company owns, owes and connects at one reporting date.",
    objectLabel: "Part 4",
    tone: "amber",
    lessonIds: ["balance-sheet", "cash-and-debt", "three-statements-connect"],
  },
  {
    id: "part-5-price-and-earnings",
    title: "At a price you choose, how many times its yearly earnings is that?",
    purpose: "Connect earnings per share and share count with a price you choose.",
    objectLabel: "Part 5",
    tone: "violet",
    lessonIds: ["eps-and-share-count", "market-cap", "pe-ratio"],
  },
  {
    id: "finish-the-checkup",
    title: "Finish: your company checkup",
    purpose: "Write the five-line checkup from the company’s own filing, then add your view.",
    objectLabel: "Finish",
    tone: "ink",
    lessonIds: ["capstone"],
  },
] as const satisfies readonly LessonChapterDefinition[];

export const lessonChapters: readonly LessonChapter[] = chapterDefinitions.map(
  ({ lessonIds, ...chapter }) => ({
    ...chapter,
    lessons: lessonIds.map(getLesson),
  }),
);

export function getLessonChapter(conceptId: ConceptId): LessonChapter {
  const chapter = lessonChapters.find((candidate) =>
    candidate.lessons.some((lesson) => lesson.id === conceptId),
  );
  if (!chapter) throw new Error(`Unknown lesson chapter: ${conceptId}`);
  return chapter;
}
