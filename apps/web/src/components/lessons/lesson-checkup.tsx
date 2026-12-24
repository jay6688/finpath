import { EvidenceDetails } from "@/components/capstone-evidence-details";
import { Block, Fine, KeepInMind, MoreDetail, PaperKey, SourceLink, Unavailable } from "@/components/paper/below";
import { Fold } from "@/components/paper/fold";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { RichText } from "@/components/paper/rich";
import { apple10K, formatDate } from "@/components/v3/format";
import type { CapstoneData } from "@/lib/capstone-data";
import { lessonParts } from "@/lib/lesson-catalog";
import { checkupSheet } from "@/lib/lesson-scenes/close";
import type { CheckupData } from "@/lib/v3-data-c";

import { CheckupDesk } from "./checkup-desk";
import { checkupViews } from "./checkup-views";
import styles from "./checkup.module.css";

/** Every record behind the lines, with what it can't establish. */
function CheckupEvidence({ capstone }: { capstone: CapstoneData }) {
  return (
    <div className={styles.evidence}>
      {capstone.casebook.map((question) => (
        <section key={question.id} aria-label={`Evidence for line ${question.number}`}>
          <h3>Line {question.number} · {lessonParts[question.number - 1]?.question ?? question.question}</h3>
          <ul>
            {question.evidence.map((record) => (
              <li key={record.id}>
                <strong>{record.label}</strong> · {record.displayValue}{" "}
                <small>
                  {record.provenance === "finpath-derived" ? "▲ FinPath calculated" : record.provenance === "reported" ? "■ reported" : "from the filing’s description"}
                </small>
                <details>
                  <summary>Inspect this record</summary>
                  <EvidenceDetails data={capstone} record={record} />
                </details>
              </li>
            ))}
          </ul>
          <p><strong>These records don’t establish:</strong> {question.unknowns.map((item) => item.label).join("; ")}.</p>
        </section>
      ))}
      <section aria-label="How the statements connect">
        <h3>How the statements connect</h3>
        <ul>
          {capstone.connections.map((connection) => <li key={connection.id}><strong>{connection.label}</strong>: {connection.boundary}</li>)}
        </ul>
      </section>
      <p>
        {capstone.company.name} · FY{capstone.filing.fiscalYear} · Form {capstone.filing.form} · accession {capstone.filing.accession} ·{" "}
        {capstone.dataStatuses.map((item) => `${item.source}: ${item.state}`).join(" · ")}
      </p>
    </div>
  );
}

export function CheckupLesson({ data }: { data: CheckupData }) {
  const player = playerProps("capstone");
  const capstone = data.state === "available" ? data.capstone : null;
  const sheet = checkupSheet(data);
  return (
    <LessonPage
      id="capstone"
      player={
        capstone ? (
          <CheckupDesk
            question={player.lesson.question}
            identity={{ company: capstone.company.slug, accession: capstone.filing.accession }}
            questions={capstone.casebook.map((item) => ({ id: item.id, evidenceIds: item.evidence.map((record) => record.id) }))}
            sheet={sheet}
          />
        ) : (
          <PaperLesson
            {...player}
            plan={null}
            unavailable={<Unavailable>{data.state === "available" ? "" : data.message} FinPath won’t write a checkup from incomplete or mismatched records.</Unavailable>}
          />
        )
      }
    >
      <KeepInMind
        notes={[
          "Each line is a fact from one filing. Your views are yours; FinPath doesn’t grade them.",
          "“Not sure” is a real answer. Saying what you’d need to know is part of the checkup.",
          "The price on line 5 is one you chose.",
        ]}
      />
      <Block title="Where the numbers come from">
        {capstone ? (
          <p>
            All five lines use one filing: {capstone.company.name}, Form {capstone.filing.form} for FY{capstone.filing.fiscalYear}, filed {formatDate(capstone.filing.filedAt)}.{" "}
            <SourceLink href={capstone.filing.sourceUrl}>SEC filing</SourceLink>
          </p>
        ) : null}
        {capstone ? <Fine>Tap a number on the sheet to see where it comes from.</Fine> : null}
        <PaperKey note={`Every figure comes from ${apple10K(capstone?.filing.fiscalYear)} via SEC company facts. Your views stay in this browser.`} />
      </Block>
      <Folds>
        {capstone ? <MoreDetail><CheckupEvidence capstone={capstone} /></MoreDetail> : null}
        {capstone ? (
          <Fold title="All steps as text">
            <ol>
              {lessonParts.map((part, index) => {
                const line = sheet.lines[index];
                return (
                  <li key={part.number}>
                    <p>
                      {line ? <RichText rich={line} sources={{}} fill={(value) => (value === "price" ? "[your price]" : "[your price ÷ diluted EPS]")} /> : part.question}{" "}
                      {checkupViews[index].question} {Object.values(checkupViews[index].labels).join(", ").toLowerCase()}?
                    </p>
                  </li>
                );
              })}
            </ol>
            <p>Then write one thing the checkup can’t tell you, and why it matters.</p>
          </Fold>
        ) : null}
      </Folds>
    </LessonPage>
  );
}
