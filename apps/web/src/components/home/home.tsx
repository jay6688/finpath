import Link from "next/link";
import type { ReactNode } from "react";

import { NewerFilingNote } from "@/components/paper/below";
import { Icon } from "@/components/paper/icons";
import { playerProps } from "@/components/paper/lesson-page";
import paper from "@/components/paper/paper.module.css";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { PageTransition } from "@/components/paper/page-transition";
import { RichText } from "@/components/paper/rich";
import { capabilityLabels, dataStateLabel, formatBillions, formatDate, roundedSumNote } from "@/components/v3/format";
import { getLesson } from "@/lib/lesson-catalog";
import { plans, loadSheet } from "@/lib/lesson-scenes/build";
import { deskRows } from "@/lib/lesson-scenes/desk-words";
import { latestGrowth } from "@/lib/lesson-scenes/part1";
import type { LessonPlan } from "@/lib/lesson-scenes/types";
import { billions, say } from "@/lib/lesson-scenes/write";
import { formatRevenueGrowthRate } from "@/lib/history-insight";
import { scaleFor } from "@/lib/paper-scene";
import type { HomeData, ReconciledIncome } from "@/lib/v3-data";

import { FlatYear } from "./flat-year";
import styles from "./home.module.css";
import { LessonList } from "./lesson-list";
import { PaperRoll } from "./paper-roll";
import { CheckupProgress, PrimaryCta } from "./progress";
import type { RollYear } from "./roll-scene";

/** Apple's year as the roll prints it. Null when the pieces can't be cut from one strip. */
function rollYear(income: ReconciledIncome): RollYear | null {
  const { lines } = income;
  const other = lines["other-income-expense-net"];
  const sales = lines["total-net-sales"];
  const pieces = [
    { name: "Cost of sales", amount: lines["total-cost-of-sales"] },
    { name: "Running costs", amount: lines["total-operating-expenses"] },
    ...(other < 0 ? [{ name: "Other costs", amount: -other }] : []),
    { name: "Tax", amount: lines["income-tax-provision"] },
    { name: "What’s left", amount: lines["net-income"], kept: true },
  ];
  if (!pieces.every((piece) => piece.amount > 0)) return null;
  const { step } = scaleFor(sales);
  const marks = Math.ceil(sales / step);
  return {
    company: income.company.name,
    year: `Fiscal ${income.statement.statement.fiscalYear}`,
    label: "Customers paid",
    value: formatBillions(sales),
    pieces: pieces.map((piece) => ({ ...piece, value: formatBillions(piece.amount) })),
    ruler: Array.from({ length: marks }, (_, index) => ({ amount: index * step, label: index ? formatBillions(index * step).replace(/\.0(?=\D|$)/u, "") : "0" })),
  };
}

function Headline() {
  return (
    <>
      <h1>Learn to read a company’s money.</h1>
      <p>15 short lessons with real numbers from Apple, Microsoft and Walmart. No finance background needed.</p>
      <PrimaryCta />
    </>
  );
}

function Opening({ data }: { data: HomeData }) {
  const apple = data.apple?.state === "available" ? data.apple : null;
  const income = data.appleIncome?.state === "available" ? data.appleIncome : null;
  // The strip and Apple's revenue record must be the same checked year and match exactly.
  const matches =
    apple && income && income.statement.statement.fiscalYear === apple.latest.fiscalYear && income.lines["total-net-sales"] === apple.latest.value;
  const plan = matches ? plans.profit({ apple: income, applePriorYear: null, others: [], error: null }) : null;
  const year = matches ? rollYear(income) : null;
  const cut = plan?.steps.at(-1)?.scene;

  if (!income || !plan || !year || !cut) {
    const reason =
      data.appleIncome?.state === "unavailable"
        ? data.appleIncome.message
        : data.apple?.state === "unavailable"
          ? data.apple.message
          : data.apple
            ? "Apple’s income statement didn’t match its revenue record."
            : "The company list is unavailable right now.";
    return (
      <section className={`${paper.desk} ${styles.pull}`} data-topdesk="" data-part={1} data-look="none" aria-label="FinPath">
        <div className={paper.mat} />
        <div className={styles.opening}>
          <div className={styles.words}><Headline /></div>
          <p className={styles.noYear} role="status" data-unavailable="">{reason} FinPath won’t draw Apple’s year without it.</p>
        </div>
      </section>
    );
  }

  const { lines, company } = income;
  const other = lines["other-income-expense-net"];
  return (
    <PaperRoll
      year={year}
      headline={<Headline />}
      cameIn={
        <>
          <h2><RichText rich={say`One year of Apple: ${billions(lines["total-net-sales"], "reported", "sales")} came in.`} sources={plan.sources} /></h2>
          {other > 0 ? (
            <p>
              <RichText rich={say`The pieces add up to slightly more: Apple also earned ${billions(other, "reported", "other")} outside its main business.`} sources={plan.sources} />
            </p>
          ) : null}
        </>
      }
      wasLeft={
        <>
          <h2><RichText rich={say`${billions(lines["net-income"], "reported", "net")} was left. In lesson 4 you make these cuts yourself.`} sources={plan.sources} /></h2>
          <p data-rounding-note="">{roundedSumNote}</p>
        </>
      }
      onDesk={[`${company.name}, ${year.year}, customers paid ${year.value} (company reported)`, ...deskRows(cut)]}
      flat={<FlatYear scene={cut} sources={plan.sources} />}
    />
  );
}

/** Lesson 5's question, playable here. The same plan, up to the cut. */
function TryOne({ plan }: { plan: LessonPlan }) {
  const lesson = getLesson("net-profit-margin");
  const player = playerProps(lesson.id);
  return (
    <section className={`${paper.desk} ${styles.tryOne}`} data-desk="" data-part={2} aria-label="Try one now">
      <div className={paper.mat} data-mat="" />
      <PaperLesson {...player} plan={{ ...plan, steps: plan.steps.slice(0, 2) }} next={{ href: lesson.href, label: "Do the whole lesson" }} onHome />
      <noscript><p className={styles.noScript}><a href={lesson.href}>Read this lesson as text</a></p></noscript>
    </section>
  );
}

function Key({ paper: kind, name, value, title, children }: { paper: string; name: string; value: string; title: string; children: ReactNode }) {
  return (
    <div>
      <p className={styles.sample} data-ev={kind}><span>{name}</span><b>{value}</b></p>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

function FourPapers({ data }: { data: HomeData }) {
  const income = data.appleIncome?.state === "available" ? data.appleIncome : null;
  const apple = data.apple?.state === "available" ? data.apple : null;
  const growth = apple ? latestGrowth(apple) : null;
  const unchecked = data.companies.find((company) => !company.capabilities.incomeStatement);
  return (
    <section className={styles.section} aria-labelledby="home-papers">
      <h2 id="home-papers">The paper tells you where a number came from</h2>
      <p className={styles.lead}>The same four kinds of paper in every lesson, so you always know who is speaking.</p>
      <div className={styles.keys}>
        <Key paper="reported" name="Net income" value={income ? `■ ${formatBillions(income.lines["net-income"])}` : "■"} title="White: the company">
          Printed in its annual filing to the US regulator.
        </Key>
        <Key paper="calculated" name="Sales growth" value={growth ? `▲ ${formatRevenueGrowthRate(growth.percentageChange)}` : "▲"} title="Blue: FinPath">
          Worked out from the company’s numbers. The working is always shown.
        </Key>
        <Key paper="yours" name="● You guessed" value="$50" title="Orange: you">
          Your guess, or a price you chose. FinPath never shows real share prices.
        </Key>
        <Key paper="none" name={unchecked ? `○ ${unchecked.name.replace(/,?\s+(Inc\.|Corporation)$/u, "")}` : "○ A company"} value="not checked yet" title="Dashed: nobody yet">
          If a number hasn’t been checked, the space stays empty.
        </Key>
      </div>
      {apple ? (
        <p className={styles.fine}>
          Apple FY{apple.latest.fiscalYear} revenue from its {apple.latest.form} filed {formatDate(apple.latest.filedAt)} · {dataStateLabel[apple.dataState]}
        </p>
      ) : null}
    </section>
  );
}

const capabilityKeys = Object.keys(capabilityLabels) as (keyof typeof capabilityLabels)[];

function Companies({ data }: { data: HomeData }) {
  return (
    <section className={styles.section} aria-labelledby="home-companies">
      <h2 id="home-companies">Three companies, checked by hand</h2>
      <p className={styles.lead}>Apple has every record the course uses. Microsoft and Walmart appear where their records are checked.</p>
      {data.companies.length > 0 ? (
        <div className={styles.scroll}>
          <table className={styles.companies}>
            <thead>
              <tr><th scope="col">Company</th><th scope="col">Year checked</th><th scope="col">Records available</th></tr>
            </thead>
            <tbody>
              {data.companies.map((company) => {
                const missing = capabilityKeys.filter((key) => !company.capabilities[key]);
                return (
                  <tr key={company.ticker}>
                    <th scope="row">
                      <Link href={`/company/${company.slug}`}>{company.name}</Link>
                      <small>{company.ticker}</small>
                    </th>
                    <td>FY{company.reviewedFiscalYear}</td>
                    <td>
                      {capabilityKeys.filter((key) => company.capabilities[key]).map((key) => capabilityLabels[key]).join(", ")}
                      {missing.length > 0 ? <small>○ Not yet: {missing.map((key) => capabilityLabels[key]).join(", ")}</small> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p role="status" data-unavailable="">The company list is unavailable right now.</p>
      )}
    </section>
  );
}

/** The sheet the course ends with, on its own mat. */
export function CheckupSection({ id }: { id: string }) {
  return (
    <section className={`${paper.desk} ${styles.checkup}`} data-part={6} aria-labelledby={id}>
      <div className={paper.mat} />
      <div>
        <h2 id={id}>You finish with your own <span>one-page</span> checkup.</h2>
        <p>Each part answers one question and prints one line on your sheet, with numbers from Apple’s own filing. In lesson 15 you add what you think of each one.</p>
        <Link className={styles.cta} href={getLesson("capstone").href}>See lesson 15 <Icon name="next" /></Link>
      </div>
      <CheckupProgress sheet={loadSheet()} />
    </section>
  );
}

export function Home({ data }: { data: HomeData }) {
  const apple = data.apple?.state === "available" ? data.apple : null;
  const margin = data.appleIncome?.state === "available" ? plans.margin({ apple: data.appleIncome, applePriorYear: null, others: [], error: null }) : null;
  return (
    <PageTransition>
      <div>
        <Opening data={data} />
        {apple?.newerFiling ? (
          <div className={styles.notice}><NewerFilingNote companyName={apple.company.name} newerFiling={apple.newerFiling} fiscalYear={apple.latest.fiscalYear} /></div>
        ) : null}
        {margin ? <TryOne plan={margin} /> : null}
        <section className={styles.section} id="lessons" aria-labelledby="home-lessons">
          <h2 id="home-lessons">15 lessons, five questions you can ask about any company</h2>
          <LessonList />
        </section>
        <CheckupSection id="home-checkup" />
        <FourPapers data={data} />
        <Companies data={data} />
      </div>
    </PageTransition>
  );
}

export function Learn() {
  return (
    <PageTransition>
      <div>
        <header className={styles.pageHead}>
          <h1>15 questions about one real company</h1>
          <p>Each part answers one question about Apple with numbers from its own filing. Finish with a five-line checkup you write yourself.</p>
          <PrimaryCta />
        </header>
        <section className={styles.section} aria-label="All lessons"><LessonList large /></section>
        <CheckupSection id="learn-checkup" />
      </div>
    </PageTransition>
  );
}
