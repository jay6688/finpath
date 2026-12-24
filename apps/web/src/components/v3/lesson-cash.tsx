import { Fragment, type ReactNode } from "react";

import { FreeCashFlowLearning } from "@/components/free-cash-flow-learning";
import { InvestingFinancingCashFlowLearning } from "@/components/investing-financing-cash-flow-learning";
import { OperatingCashFlowLearning } from "@/components/operating-cash-flow-learning";
import { company10K, formatBillions, formatDate, formatExactUsd, formatSignedBillions, unroundedGapNote } from "@/components/v3/format";
import { cashLessonContent } from "@/content/cash-flow-lessons";
import type { CapstoneData } from "@/lib/capstone-data";
import type { CashChain } from "@/lib/cash-chain";
import type { ReportedEvidence } from "@/lib/evidence";
import { getLesson } from "@/lib/lesson-catalog";
import type { CashLessonData } from "@/lib/v3-data-b";
import type { CashActivityPresentation, FreeCashFlowPresentation } from "@/lib/cash-flow-learning";
import type { OperatingCashFlowPresentation } from "@/lib/operating-cash-flow";

import { OperatingClause } from "./checkup-lines";
import { CashWaterfall } from "./hero-waterfall";
import { LessonPager } from "./pager";
import {
  CompanySwitcher,
  Hero,
  InlineNum,
  LessonTop,
  Notes,
  NumberKey,
  Num,
  Receipt,
  ReceiptRow,
  SayLine,
  Section,
  SourceLink,
  Unavailable,
  V3Page,
  WorkItThrough,
  checkupCompany,
  shortCompanyName,
} from "./ui";
import styles from "./v3.module.css";

const value = (evidence: ReportedEvidence) => evidence.reportedFact.value;

function FilingNote({ data }: { data: CashChain }) {
  return (
    <p className={styles.fine}>
      {data.company.name} · FY{data.filing.fiscalYear} · {formatDate(data.filing.startDate)} – {formatDate(data.filing.endDate)} · Form{" "}
      {data.filing.form} filed {formatDate(data.filing.filedAt)} · accession {data.filing.accession} ·{" "}
      <SourceLink href={data.filing.sourceUrl}>SEC filing</SourceLink>
    </p>
  );
}

/** Signed cash amount in words: inflows "added", outflows "used". */
function cashVerb(amount: number): { verb: string; abs: number } {
  return amount >= 0 ? { verb: "added", abs: amount } : { verb: "used", abs: -amount };
}

/** The company this page shows; Apple when nothing could be loaded. */
const pageCompany = (data: CashLessonData<unknown>) => shortCompanyName(data.selected?.name ?? checkupCompany.shortName);

/** Companies with a reviewed cash flow statement, and plainly who has none yet. */
function CashCompanies({ data, href }: { data: CashLessonData<unknown>; href: string }) {
  if (!data.selected) return null;
  return (
    <div>
      <CompanySwitcher companies={data.companies} selectedTicker={data.selected.ticker} hrefFor={(slug) => `${href}?company=${slug}`} />
      {data.notReviewed.map((company) => (
        <p key={company.ticker} className={styles.switcherNote}>
          FinPath hasn’t checked {shortCompanyName(company.name)}’s cash flow statement yet.
        </p>
      ))}
    </div>
  );
}

/** Where this page's statement came from, including lines Company Facts leaves out. */
function sourceNote(data: CashLessonData<unknown>, statements: string): string {
  const fiscalYear = data.chain.state === "available" ? data.chain.data.filing.fiscalYear : null;
  const ownTags =
    data.lesson.state === "available" &&
    data.lesson.statement.statement.sections.some((section) => section.lines.some((line) => (line.taxonomy ?? "us-gaap") !== "us-gaap"));
  return `${statements} from ${company10K(pageCompany(data), fiscalYear)} via SEC company facts${
    ownTags ? "; a few lines come from the data file inside the same filing" : ""
  }.`;
}

/** The checkup line stays Apple's whichever company the page shows. */
const checkupNote = (data: CashLessonData<unknown>) =>
  data.selected && data.selected.ticker !== checkupCompany.ticker
    ? `Your checkup is about ${checkupCompany.shortName}, so this line keeps ${checkupCompany.shortName}’s numbers.`
    : null;

/* Part 3 line. Each draft states only its own lesson's fact; lesson 8 completes
   the line with the one fact that answers Part 3 (cash from operations next to
   net income). A completed line stays within about 30 words. */
function OperatingDraft({ data }: { data: CapstoneData }) {
  return (
    <>
      In FY{data.filing.fiscalYear}, Apple’s day-to-day operations brought in{" "}
      <InlineNum kind="reported">{formatBillions(value(data.cash.operatingCashFlow))}</InlineNum> of cash.
    </>
  );
}

function ActivityClause({ data }: { data: CapstoneData }) {
  const investing = cashVerb(value(data.cash.activityEvidence.investing));
  const financing = cashVerb(value(data.cash.activityEvidence.financing));
  return (
    <>
      In FY{data.filing.fiscalYear}, Apple’s investing activities {investing.verb} <InlineNum kind="reported">{formatBillions(investing.abs)}</InlineNum> and financing
      activities {financing.verb} <InlineNum kind="reported">{formatBillions(financing.abs)}</InlineNum>.
    </>
  );
}

function ChainUnavailable({ data }: { data: CashLessonData<unknown> }) {
  return (
    <Unavailable>
      {data.chain.state === "unavailable" ? data.chain.message : ""} FinPath won’t show a guessed number.
    </Unavailable>
  );
}

/* ---------------- Lesson 6 · Operating cash flow ---------------- */

export function V3OperatingCashLesson({ data }: { data: CashLessonData<OperatingCashFlowPresentation> }) {
  const lesson = getLesson("operating-cash-flow");
  const chain = data.chain.state === "available" ? data.chain.data : null;
  const apple = data.appleChain.state === "available" ? data.appleChain.data : null;
  const name = pageCompany(data);
  const ocf = chain ? value(chain.cash.operatingCashFlow) : 0;
  const ni = chain ? value(chain.netIncome) : 0;
  const max = Math.max(ocf, ni);

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        <CashCompanies data={data} href={lesson.href} />
        {chain ? (
          <div className={styles.heroStack}>
            <Num kind="reported" size="xl" source={`${name} reported · FY${chain.filing.fiscalYear} operating cash flow`} value={formatBillions(ocf)}>
              of cash came in from running the business, before investing and financing
            </Num>
          </div>
        ) : (
          <ChainUnavailable data={data} />
        )}
      </Hero>

      {chain ? (
        <Section title="One line from the cash flow statement" tone="white">
          <Receipt summary={`How we got ${formatBillions(ocf)}`}>
            <ReceiptRow label={cashLessonContent(chain.company.ticker).operating.lines["cash-generated-by-operating-activities"]?.reportedLabel ?? "Operating cash flow"}>
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(ocf)} />
            </ReceiptRow>
            <FilingNote data={chain} />
          </Receipt>
        </Section>
      ) : null}

      {chain ? (
        <Section title="Cash from operations next to net income, same year" tone="navy">
          <div className={styles.compareRows}>
            {[
              ["Operating cash flow", ocf],
              ["Net income", ni],
            ].map(([label, amount]) => (
              <div key={label as string} className={styles.compareRow}>
                <span className={styles.compareName}>
                  <strong>{label}</strong>
                  <small>FY{chain.filing.fiscalYear}</small>
                </span>
                <div className={styles.compareValue}>
                  <Num kind="reported" size="md" source={`${name} reported`} value={formatBillions(amount as number)} />
                  <div className={styles.barTrack} aria-hidden="true">
                    <div className={`${styles.barFill} ${styles.barFillReported}`} style={{ width: `${max > 0 ? ((amount as number) / max) * 100 : 0}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className={styles.fine}>
            {max > 0 && Math.abs(ni - ocf) / max < 0.05 ? "The bars are almost the same length: the gap is " : "The gap is "}<InlineNum kind="calculated">{formatBillions(Math.abs(ni - ocf))}</InlineNum>. {name}’s cash flow
            statement shows the adjustments between the two; the next section walks through them. <span data-rounding-note="">{unroundedGapNote}</span>
          </p>
        </Section>
      ) : null}

      {data.lesson.state === "available" ? (
        <WorkItThrough title="Walk from net income to cash">
          <OperatingCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
        </WorkItThrough>
      ) : null}

      <Section title="Your line for Part 3, started" tone="bone">
        {apple ? (
          <SayLine
            conceptId="operating-cash-flow"
            note={checkupNote(data)}
            sentence={<OperatingDraft data={apple} />}
            lookAt={[
              "Whether cash from operations stays close to net income over several years.",
              "Big one-off items that move one but not the other.",
              "What the company did with the cash. That’s the next lesson.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until Apple’s cash flow statement loads.</Unavailable>
        )}
      </Section>

      <Section title="Keep in mind" tone="white">
        <Notes
          notes={[
            "Net income counts what was earned; operating cash flow counts cash that actually moved.",
            "The two can be close in one year and far apart in another.",
            "Operating cash flow is before spending on investments. That comes next.",
          ]}
          more={
            data.lesson.state === "available" ? (
              <OperatingCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            ) : undefined
          }
        />
      </Section>

      <LessonPager conceptId="operating-cash-flow" />
      <NumberKey dataNote={sourceNote(data, "Cash flow and income statements")} />
    </V3Page>
  );
}

/* ---------------- Lesson 7 · Investing and financing ---------------- */

/** The waterfall's step texts, one per reported bar. They carry every number and
    use the same in/out wording as the checkup line (cashVerb), so an inflow is
    never described as cash going out. */
function waterfallSteps(chain: CashChain): ReactNode[] {
  const operating = value(chain.cash.activityEvidence.operating);
  const investing = value(chain.cash.activityEvidence.investing);
  const financing = value(chain.cash.activityEvidence.financing);
  const exchangeRates = chain.exchangeRateEffect ? value(chain.exchangeRateEffect) : null;
  const reported = value(chain.cash.activityEvidence.reportedChange);
  const activities = operating + investing + financing;
  const net = activities + (exchangeRates ?? 0);
  const op = cashVerb(operating);
  const inv = cashVerb(investing);
  const fin = cashVerb(financing);
  const sameAsReported =
    net === reported ? (
      <>
        , the same as the change in cash {shortCompanyName(chain.company.name)} reported (<InlineNum kind="reported">{formatSignedBillions(reported)}</InlineNum>).
        FinPath checks that the two match exactly.
      </>
    ) : (
      "."
    );
  return [
    <Fragment key="step-1">
      <strong>Step 1.</strong> Start at $0. In FY{chain.filing.fiscalYear}, operating activities {op.verb}{" "}
      <InlineNum kind="reported">{formatBillions(op.abs)}</InlineNum> of cash.
    </Fragment>,
    <Fragment key="step-2">
      <strong>Step 2.</strong> Investing activities {inv.verb} <InlineNum kind="reported">{formatBillions(inv.abs)}</InlineNum>
      {investing >= 0 ? ", so this bar goes up: cash came in from investing over the year." : "."}
    </Fragment>,
    <Fragment key="step-3">
      <strong>Step 3.</strong> Financing activities {fin.verb} <InlineNum kind="reported">{formatBillions(fin.abs)}</InlineNum>. The net of the
      three activities is <InlineNum kind="calculated">{formatSignedBillions(activities)}</InlineNum>
      {exchangeRates === null ? sameAsReported : "."}
    </Fragment>,
    ...(exchangeRates === null
      ? []
      : [
          <Fragment key="step-4">
            <strong>Step 4.</strong> Exchange rates changed the dollar value of cash held in other currencies by{" "}
            <InlineNum kind="reported">{formatSignedBillions(exchangeRates)}</InlineNum>. That brings the total to{" "}
            <InlineNum kind="calculated">{formatSignedBillions(net)}</InlineNum>
            {sameAsReported}
          </Fragment>,
        ]),
  ];
}

export function V3ActivityLesson({ data }: { data: CashLessonData<CashActivityPresentation> }) {
  const lesson = getLesson("investing-financing-cash-flow");
  const chain = data.chain.state === "available" ? data.chain.data : null;
  const apple = data.appleChain.state === "available" ? data.appleChain.data : null;
  const name = pageCompany(data);
  const activities = chain
    ? ([
        ["Operating", value(chain.cash.activityEvidence.operating)],
        ["Investing", value(chain.cash.activityEvidence.investing)],
        ["Financing", value(chain.cash.activityEvidence.financing)],
      ] as const)
    : [];
  const max = Math.max(...activities.map(([, amount]) => Math.abs(amount)), 0);
  const change = chain ? value(chain.cash.activityEvidence.reportedChange) : 0;
  const exchangeRates = chain?.exchangeRateEffect ? value(chain.exchangeRateEffect) : null;

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        <CashCompanies data={data} href={lesson.href} />
        {chain ? (
          <CashWaterfall
            key={chain.company.ticker}
            values={{
              operating: value(chain.cash.activityEvidence.operating),
              investing: value(chain.cash.activityEvidence.investing),
              financing: value(chain.cash.activityEvidence.financing),
              exchangeRates,
            }}
            companyName={name}
            fiscalYear={chain.filing.fiscalYear}
            steps={waterfallSteps(chain)}
          />
        ) : (
          <ChainUnavailable data={data} />
        )}
      </Hero>

      {chain ? (
        <Section
          title={exchangeRates === null ? "Three activities add up to the change in cash" : "Three activities and exchange rates add up to the change in cash"}
          tone="white"
        >
          <Receipt summary={`How we got ${change >= 0 ? "+" : ""}${formatBillions(change)}`}>
            {activities.map(([label, amount]) => (
              <ReceiptRow key={label} label={`${label} activities`}>
                <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(amount)} />
              </ReceiptRow>
            ))}
            {exchangeRates === null ? null : (
              <ReceiptRow label="Effect of exchange rates">
                <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(exchangeRates)} />
              </ReceiptRow>
            )}
            <ReceiptRow label="= Change in cash">
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(change)} />
            </ReceiptRow>
            <FilingNote data={chain} />
          </Receipt>
        </Section>
      ) : null}

      {chain ? (
        <Section title="Where cash came from, and where it went" tone="navy">
          <div className={styles.compareRows}>
            {activities.map(([label, amount]) => (
              <div key={label} className={styles.compareRow}>
                <span className={styles.compareName}>
                  <strong>{label}</strong>
                  <small>{amount >= 0 ? "cash came in" : "cash went out"}</small>
                </span>
                <div className={styles.compareValue}>
                  <Num
                    kind="reported"
                    size="md"
                    source={`${name} reported`}
                    value={formatBillions(amount)}
                    provenance={{
                      role: `${name} reported`,
                      lines: [
                        `${label} activities, FY${chain.filing.fiscalYear} (${formatDate(chain.filing.startDate)} – ${formatDate(chain.filing.endDate)})`,
                        `Form ${chain.filing.form}, filed ${formatDate(chain.filing.filedAt)}`,
                        `Accession ${chain.filing.accession}`,
                      ],
                      href: chain.filing.sourceUrl,
                    }}
                  />
                  <div className={styles.barTrack} aria-hidden="true">
                    <div className={`${styles.barFill} ${styles.barFillReported}`} style={{ width: `${max > 0 ? (Math.abs(amount) / max) * 100 : 0}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className={styles.fine}>Bars show size only. The sign says whether cash came in (+) or went out (−).</p>
          {exchangeRates === null ? null : (
            <p className={styles.fine}>
              Exchange rates changed cash by another <InlineNum kind="reported">{formatSignedBillions(exchangeRates)}</InlineNum>. That is a
              change in value, not money coming in or going out, so it isn’t one of the three.
            </p>
          )}
        </Section>
      ) : null}

      {data.lesson.state === "available" ? (
        <WorkItThrough title="Follow each activity into the year’s change in cash">
          <InvestingFinancingCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
        </WorkItThrough>
      ) : null}

      <Section title="Your line for Part 3, continued" tone="bone">
        {apple ? (
          <SayLine
            conceptId="investing-financing-cash-flow"
            note={checkupNote(data)}
            sentence={<ActivityClause data={apple} />}
            lookAt={[
              "Which specific lines drove investing and financing, not just the totals.",
              "Whether the same pattern repeats over several years.",
              "Cash returned to shareholders versus cash invested in the business.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until Apple’s cash flow statement loads.</Unavailable>
        )}
      </Section>

      <Section title="Keep in mind" tone="white">
        <Notes
          notes={[
            "Investing can bring cash in, for example when investments are sold or mature.",
            "Financing includes paying shareholders and repaying or raising debt.",
            "A fall in cash isn’t automatically bad, and a rise isn’t automatically good.",
          ]}
          more={
            data.lesson.state === "available" ? (
              <InvestingFinancingCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            ) : undefined
          }
        />
      </Section>

      <LessonPager conceptId="investing-financing-cash-flow" />
      <NumberKey dataNote={sourceNote(data, "Cash flow statement")} />
    </V3Page>
  );
}

/* ---------------- Lesson 8 · Free cash flow ---------------- */

export function V3FreeCashLesson({ data }: { data: CashLessonData<FreeCashFlowPresentation> }) {
  const lesson = getLesson("free-cash-flow");
  const chain = data.chain.state === "available" ? data.chain.data : null;
  const apple = data.appleChain.state === "available" ? data.appleChain.data : null;
  const name = pageCompany(data);
  const fcf = chain ? chain.cash.freeCashFlow.calculation.exactResult : 0;
  const ni = chain ? value(chain.netIncome) : 0;
  const [ocfInput, capexInput] = chain ? chain.cash.freeCashFlow.inputs : [];
  const max = Math.max(Math.abs(fcf), Math.abs(ni));

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        <CashCompanies data={data} href={lesson.href} />
        {chain ? (
          <div className={styles.heroStack}>
            <Num kind="calculated" size="xl" source={`FinPath calculated from ${name}’s filing`} value={formatBillions(fcf)}>
              left after money spent on property and equipment in FY{chain.filing.fiscalYear}
            </Num>
          </div>
        ) : (
          <ChainUnavailable data={data} />
        )}
      </Hero>

      {chain && ocfInput && capexInput ? (
        <Section title="Operating cash flow minus spending on property and equipment" tone="white">
          <Receipt summary={`How we got ${formatBillions(fcf)}`}>
            <ReceiptRow label={ocfInput.metric.label}>
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(value(ocfInput))} />
            </ReceiptRow>
            <ReceiptRow label={`− ${capexInput.metric.label}`}>
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(value(capexInput))} />
            </ReceiptRow>
            <ReceiptRow label="= Free cash flow">
              <Num kind="calculated" size="sm" source="FinPath calculated" value={formatExactUsd(fcf)} />
            </ReceiptRow>
            <p className={styles.fine}>{chain.cash.freeCashFlow.calculation.type === "difference-amount" ? chain.cash.freeCashFlow.calculation.definitionNote : null}</p>
            <FilingNote data={chain} />
          </Receipt>
        </Section>
      ) : null}

      {chain ? (
        <Section title="Free cash flow next to net income, same year" tone="navy">
          <div className={styles.compareRows}>
            {[
              ["Free cash flow", fcf, "calculated"],
              ["Net income", ni, "reported"],
            ].map(([label, amount, kind]) => (
              <div key={label as string} className={styles.compareRow}>
                <span className={styles.compareName}>
                  <strong>{label}</strong>
                  <small>FY{chain.filing.fiscalYear}</small>
                </span>
                <div className={styles.compareValue}>
                  <Num
                    kind={kind as "calculated" | "reported"}
                    size="md"
                    source={kind === "calculated" ? "FinPath calculated" : `${name} reported`}
                    value={formatBillions(amount as number)}
                  />
                  <div className={styles.barTrack} aria-hidden="true">
                    <div
                      className={`${styles.barFill} ${kind === "reported" ? styles.barFillReported : ""}`}
                      style={{ width: `${max > 0 ? (Math.abs(amount as number) / max) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      {data.lesson.state === "available" ? (
        <WorkItThrough title="Build free cash flow from its two inputs">
          <FreeCashFlowLearning cashFlowStatement={data.lesson.statement} part="practice" presentation={data.lesson.presentation} />
        </WorkItThrough>
      ) : null}

      <Section title="Your line for Part 3, complete" tone="bone">
        {apple ? (
          <SayLine
            conceptId="free-cash-flow"
            note={checkupNote(data)}
            sentence={<OperatingClause data={apple} />}
            lookAt={[
              "Free cash flow over several years, not just one.",
              "Whether spending on property and equipment is unusually high or low this year.",
              "How the company used free cash flow: investing, paying shareholders or repaying debt.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until Apple’s cash flow statement loads.</Unavailable>
        )}
      </Section>

      <Section title="Keep in mind" tone="white">
        <Notes
          notes={[
            `Free cash flow is a FinPath calculation, not a line ${name} reports.`,
            "Companies and analysts define free cash flow in slightly different ways.",
            "One year’s free cash flow can swing with unusual spending.",
          ]}
          more={
            data.lesson.state === "available" ? (
              <FreeCashFlowLearning cashFlowStatement={data.lesson.statement} part="detail" presentation={data.lesson.presentation} />
            ) : undefined
          }
        />
      </Section>

      <LessonPager conceptId="free-cash-flow" />
      <NumberKey dataNote={`${sourceNote(data, "Cash flow statement")} Free cash flow is calculated by FinPath.`} />
    </V3Page>
  );
}
