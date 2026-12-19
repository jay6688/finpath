import { capabilityLabels, dataStateLabel, formatBillions, formatDate } from "@/components/v3/format";
import { Fragment, type ReactNode } from "react";

import type { HomeData, ReconciledIncome } from "@/lib/v3-data";

import { RevenueFlow, type FlowLines } from "./hero-flow";
import { AnimatedNumber } from "./motion";
import { CheckupProgress, LessonParts, PrimaryCta } from "./progress";
import { InlineNum, NewerFilingNote, NumberKey, Num, Section, Unavailable, V3Page } from "./ui";
import styles from "./v3.module.css";

const capabilityKeys = Object.keys(capabilityLabels) as (keyof typeof capabilityLabels)[];

function flowLines(income: ReconciledIncome): FlowLines {
  const line = income.lines;
  return {
    revenue: line["total-net-sales"],
    costOfSales: line["total-cost-of-sales"],
    grossMargin: line["gross-margin"],
    operatingExpenses: line["total-operating-expenses"],
    operatingIncome: line["operating-income"],
    otherIncomeExpense: line["other-income-expense-net"],
    incomeBeforeTaxes: line["income-before-income-taxes"],
    incomeTax: line["income-tax-provision"],
    netIncome: line["net-income"],
  };
}

/** The two step texts carry every number in words, so the chart is never the only place they appear. */
function flowSteps(lines: FlowLines, year: number): [ReactNode, ReactNode] {
  const other = lines.otherIncomeExpense;
  return [
    <Fragment key="step-1">
      <strong>Step 1.</strong> In FY{year} customers paid Apple <InlineNum kind="reported">{formatBillions(lines.revenue)}</InlineNum>. Its
      income statement splits that into cost of sales, <InlineNum kind="reported">{formatBillions(lines.costOfSales)}</InlineNum>, and gross
      margin, <InlineNum kind="reported">{formatBillions(lines.grossMargin)}</InlineNum>.
    </Fragment>,
    <Fragment key="step-2">
      <strong>Step 2.</strong> Operating expenses of <InlineNum kind="reported">{formatBillions(lines.operatingExpenses)}</InlineNum> leave
      operating income of <InlineNum kind="reported">{formatBillions(lines.operatingIncome)}</InlineNum>. Other income/(expense), net of{" "}
      <InlineNum kind="reported">{formatBillions(other)}</InlineNum> gives income before taxes of{" "}
      <InlineNum kind="reported">{formatBillions(lines.incomeBeforeTaxes)}</InlineNum>. After income tax of{" "}
      <InlineNum kind="reported">{formatBillions(lines.incomeTax)}</InlineNum>, net income is{" "}
      <InlineNum kind="reported">{formatBillions(lines.netIncome)}</InlineNum>.
    </Fragment>,
  ];
}

/** The phone chart's three steps: each sentence names exactly what its chart step draws. */
function phoneFlowSteps(lines: FlowLines, year: number): [ReactNode, ReactNode, ReactNode] {
  const other = lines.otherIncomeExpense;
  return [
    <Fragment key="phone-step-1">
      <strong>Step 1.</strong> In FY{year} customers paid Apple <InlineNum kind="reported">{formatBillions(lines.revenue)}</InlineNum>. Cost of
      sales took <InlineNum kind="reported">{formatBillions(lines.costOfSales)}</InlineNum>, leaving gross margin of{" "}
      <InlineNum kind="reported">{formatBillions(lines.grossMargin)}</InlineNum>.
    </Fragment>,
    <Fragment key="phone-step-2">
      <strong>Step 2.</strong> From gross margin, operating expenses took <InlineNum kind="reported">{formatBillions(lines.operatingExpenses)}</InlineNum>,
      leaving operating income of <InlineNum kind="reported">{formatBillions(lines.operatingIncome)}</InlineNum>.
    </Fragment>,
    <Fragment key="phone-step-3">
      <strong>Step 3.</strong> Other income/(expense), net of <InlineNum kind="reported">{formatBillions(other)}</InlineNum> gives income before
      taxes of <InlineNum kind="reported">{formatBillions(lines.incomeBeforeTaxes)}</InlineNum>. After income tax of{" "}
      <InlineNum kind="reported">{formatBillions(lines.incomeTax)}</InlineNum>, net income is{" "}
      <InlineNum kind="reported">{formatBillions(lines.netIncome)}</InlineNum>.
    </Fragment>,
  ];
}

export function V3Home({ data }: { data: HomeData }) {
  const apple = data.apple?.state === "available" ? data.apple : null;
  const income = data.appleIncome?.state === "available" ? data.appleIncome : null;
  // The chart and the headline number must come from the same reviewed year and match exactly.
  const flow =
    apple && income && income.statement.statement.fiscalYear === apple.latest.fiscalYear && income.lines["total-net-sales"] === apple.latest.value
      ? flowLines(income)
      : null;

  return (
    <V3Page>
      <section className={styles.homeHero} aria-labelledby="home-hero">
        {apple ? (
          <Num
            kind="reported"
            size="xl"
            source={`${apple.company.name} reported · FY${apple.latest.fiscalYear}`}
            value={<AnimatedNumber value={apple.latest.value} format="billions" />}
            provenance={{
              role: `${apple.company.name} reported`,
              lines: [
                `Revenue, FY${apple.latest.fiscalYear} (${formatDate(apple.latest.startDate)} – ${formatDate(apple.latest.endDate)})`,
                `Form ${apple.latest.form}, filed ${formatDate(apple.latest.filedAt)}`,
                `Accession ${apple.latest.accession}`,
              ],
              href: apple.latest.sourceUrl,
            }}
          />
        ) : null}
        <h1 id="home-hero" className={styles.homeLine}>
          {apple ? (
            <>
              That’s what customers paid {apple.company.name} in one year. <em>Where does it all go?</em>
            </>
          ) : (
            "Learn to read a real company, one question at a time."
          )}
        </h1>
        {apple ? (
          <NewerFilingNote companyName={apple.company.name} newerFiling={apple.newerFiling} fiscalYear={apple.latest.fiscalYear} />
        ) : null}
        <PrimaryCta />
      </section>

      {apple ? (
        <Section title="Where it goes, line by line" tone="white">
          {flow && income ? (
            <RevenueFlow
              lines={flow}
              companyName={apple.company.name}
              fiscalYear={income.statement.statement.fiscalYear}
              steps={flowSteps(flow, income.statement.statement.fiscalYear)}
              phoneSteps={phoneFlowSteps(flow, income.statement.statement.fiscalYear)}
            />
          ) : (
            <Unavailable>
              {data.appleIncome?.state === "unavailable" ? data.appleIncome.message : "Apple’s income statement didn’t match the revenue above."} FinPath
              won’t draw the flow without it.
            </Unavailable>
          )}
        </Section>
      ) : null}

      <section className={`${styles.section} ${styles.tone_white}`} aria-labelledby="home-goal">
        <div className={styles.sectionInner}>
          <h2 id="home-goal" className={styles.sectionTitle}>A five-line checkup of Apple, written by you</h2>
          <p className={styles.lede}>
            Each part fills one line from Apple’s filing. In lesson 15 you add your view.
          </p>
          <CheckupProgress />
        </div>
      </section>

      <section className={`${styles.section} ${styles.tone_bone}`} id="lessons" aria-labelledby="home-lessons">
        <div className={styles.sectionInner}>
          <h2 id="home-lessons" className={styles.sectionTitle}>Every lesson is a question</h2>
          <LessonParts />
        </div>
      </section>

      <section className={`${styles.section} ${styles.tone_white}`} aria-labelledby="home-companies">
        <div className={styles.sectionInner}>
          <h2 id="home-companies" className={styles.sectionTitle}>Three companies, checked by hand</h2>
          <p className={styles.lede}>
            Apple has every record the course uses. Microsoft and Walmart appear where their records are checked.
          </p>
          {data.companies.length > 0 ? (
            <div className={styles.tableScroll}>
              <table className={styles.companies}>
                <thead>
                  <tr>
                    <th scope="col">Company</th>
                    <th scope="col">Year checked</th>
                    <th scope="col">Records available</th>
                  </tr>
                </thead>
                <tbody>
                  {data.companies.map((company) => (
                    <tr key={company.ticker}>
                      <th scope="row">
                        <a href={`/company/${company.slug}`}>{company.name}</a>
                        <small>{company.ticker}</small>
                      </th>
                      <td className={styles.tnum}>FY{company.reviewedFiscalYear}</td>
                      <td>
                        <span className={styles.chips}>
                          {capabilityKeys.map((key) =>
                            company.capabilities[key] ? (
                              <span key={key} className={styles.chip}>{capabilityLabels[key]}</span>
                            ) : (
                              <span key={key} className={`${styles.chip} ${styles.chipMissing}`}>
                                ○ {capabilityLabels[key]} not yet
                              </span>
                            ),
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.unavailable}>The company list is unavailable right now.</p>
          )}
        </div>
      </section>

      <NumberKey
        dataNote={
          apple
            ? `Apple FY${apple.latest.fiscalYear} Revenue from its ${apple.latest.form} filed ${formatDate(apple.latest.filedAt)} · ${dataStateLabel[apple.dataState]}`
            : undefined
        }
      />
    </V3Page>
  );
}

export function V3Learn() {
  return (
    <V3Page>
      <div className={styles.lessonTop}>
        <p className={styles.crumb}>Learn</p>
        <h1 className={styles.lessonTitle}>15 questions about one real company</h1>
        <p className={styles.lede}>
          Each part answers one question about Apple with numbers from its own filing. Finish with a
          five-line checkup you write yourself.
        </p>
        <div style={{ marginTop: "1.25rem" }}>
          <PrimaryCta />
        </div>
      </div>
      <section className={`${styles.section} ${styles.tone_bone}`} aria-label="All lessons">
        <div className={styles.sectionInner}>
          <LessonParts showGoals />
        </div>
      </section>
      <section className={`${styles.section} ${styles.tone_white}`} aria-labelledby="learn-goal">
        <div className={styles.sectionInner}>
          <h2 id="learn-goal" className={styles.sectionTitle}>Your five-line checkup</h2>
          <CheckupProgress />
        </div>
      </section>
      <NumberKey />
    </V3Page>
  );
}
