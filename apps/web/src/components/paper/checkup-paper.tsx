/* The learner's Apple checkup, printed on one sheet. A line that is not on the
   sheet yet shows its question instead; nothing is filled in ahead of time. */
import type { ReactNode } from "react";

import { lessonParts } from "@/lib/lesson-catalog";
import type { CheckupSheet, LiveValue } from "@/lib/lesson-scenes/types";

import styles from "./paper.module.css";
import { RichText } from "./rich";

export function CheckupPaper({
  sheet,
  printed,
  fresh,
  dimmed,
  views,
  lineFive,
  fill,
}: {
  sheet: CheckupSheet;
  /** Which of the five lines are on the sheet. */
  printed: (part: number) => boolean;
  /** The line being printed right now. */
  fresh?: number;
  /** Lesson 15: every line but this one steps back. */
  dimmed?: number;
  /** The learner's own words, one sticky note per line. */
  views?: Array<string | null>;
  /** Lesson 15 without a usable price: what line 5 says instead. */
  lineFive?: ReactNode;
  fill?: (value: LiveValue) => string;
}) {
  return (
    <div className={styles.report}>
      <p className={styles.reportHead}>
        <b>Apple Inc. checkup</b> <span>{sheet.fiscalYear ? `Fiscal ${sheet.fiscalYear} · ` : ""}written by you</span>
      </p>
      <ol>
        {lessonParts.map((part, index) => {
          const line = sheet.lines[index];
          const on = printed(part.number);
          const view = views?.[index];
          return (
            <li
              key={part.number}
              data-line=""
              data-state={!on ? "todo" : fresh === part.number ? "new" : "printed"}
              data-dim={dimmed !== undefined && dimmed !== part.number ? "" : undefined}
            >
              <i aria-hidden="true">{part.number}</i>
              <span>
                {!on ? part.question : part.number === 5 && lineFive ? lineFive : line ? <RichText rich={line} sources={sheet.sources} fill={fill} /> : "This line can’t be loaded right now, so it stays empty."}
                {view ? <> <em className={styles.sticky}>● {view}</em></> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
