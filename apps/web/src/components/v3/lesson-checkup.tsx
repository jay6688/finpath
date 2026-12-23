import { getLesson } from "@/lib/lesson-catalog";
import type { CheckupData } from "@/lib/v3-data-c";

import { Checkup, CheckupEvidence } from "./checkup";
import { apple10K } from "./format";
import { LessonPager } from "./pager";
import { LessonTop, Notes, NumberKey, Section, Unavailable, V3Page } from "./ui";

/* ---------------- Lesson 15 · Your checkup ---------------- */

export function V3CheckupLesson({ data }: { data: CheckupData }) {
  const lesson = getLesson("capstone");
  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      {data.state === "available" ? (
        <Checkup capstone={data.capstone} position={data.position} income={data.income} priorIncome={data.priorIncome} />
      ) : (
        <Section label="Your checkup" title="Not available right now" tone="white">
          <Unavailable>{data.message} FinPath won’t write a checkup from incomplete or mismatched records.</Unavailable>
        </Section>
      )}

      <Section title="Keep in mind" tone="white">
        <Notes
          notes={[
            "Each line is a fact from one filing. Your views are yours; FinPath doesn’t grade them.",
            "“Not sure” is a real answer. Saying what you’d need to know is part of the checkup.",
            "The price on line 5 is one you chose."
          ]}
          more={data.state === "available" ? <CheckupEvidence capstone={data.capstone} /> : undefined}
        />
      </Section>

      <LessonPager conceptId="capstone" />
      <NumberKey dataNote={`Every figure comes from ${apple10K(data.state === "available" ? data.capstone.filing.fiscalYear : null)} via SEC company facts. Your views stay in this browser.`} />
    </V3Page>
  );
}
