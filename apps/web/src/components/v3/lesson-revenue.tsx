import { RevenueHistory } from "@/components/revenue-history";
import { RevenueLearning } from "@/components/revenue-learning";
import { formatBillions, formatDate, formatExactUsd } from "@/components/v3/format";
import type { AnnualFinancialFact } from "@/lib/api";
import { getBusinessModelProfile } from "@/content/business-models";
import { formatRevenueGrowthRate, type RevenueGrowthRow } from "@/lib/history-insight";

import { howItGetsPaidShort } from "./business-sentences";
import { getLesson } from "@/lib/lesson-catalog";
import type { LatestRevenue, RevenueLessonData } from "@/lib/v3-data";

import { BusinessLine } from "./checkup-lines";
import {
  CompanyLessonPager,
  CompanyLinks,
  CompanyRevenueHero,
  CompanyRevenueLearning,
  CompanyScope,
  ForCompany,
  type HeroEntry,
} from "./company-scope";
import { type Provenance } from "./motion";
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
  NewerFilingNote,
  Unavailable,
  V3Page,
  WorkItThrough,
  shortCompanyName,
} from "./ui";
import styles from "./v3.module.css";

type AvailableRevenue = Extract<LatestRevenue, { state: "available" }>;
type AvailableGrowth = Extract<RevenueGrowthRow, { state: "available" }>;

const period = (fact: AnnualFinancialFact) =>
  `FY${fact.fiscalYear} · ${formatDate(fact.startDate)} – ${formatDate(fact.endDate)}`;

const latestGrowth = (entry: AvailableRevenue): AvailableGrowth | null =>
  entry.growth.filter((row): row is AvailableGrowth => row.state === "available").at(-1) ?? null;

function FactReceipt({ fact, companyName }: { fact: AnnualFinancialFact; companyName: string }) {
  return (
    <Receipt summary={`How we got ${formatBillions(fact.value)}`}>
      <ReceiptRow label="Revenue, exactly as reported">
        <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(fact.value)} />
      </ReceiptRow>
      <ReceiptRow label="Shown in billions">
        <span className={styles.tnum}>{formatExactUsd(fact.value)} ÷ 1,000,000,000 = {formatBillions(fact.value, 2)}</span>
      </ReceiptRow>
      <p className={styles.fine}>
        {companyName} · {period(fact)} · Form {fact.form} filed {formatDate(fact.filedAt)} · accession {fact.accession} ·{" "}
        <SourceLink href={fact.sourceUrl}>SEC filing</SourceLink>
      </p>
    </Receipt>
  );
}

function RevenueBars({ entries, selectedTicker }: { entries: LatestRevenue[]; selectedTicker: string }) {
  const max = Math.max(...entries.flatMap((entry) => (entry.state === "available" ? [entry.latest.value] : [0])));
  return (
    <div className={styles.compareRows}>
      {entries.map((entry) => (
        <div key={entry.company.ticker} className={styles.compareRow} data-selected={entry.company.ticker === selectedTicker ? "" : undefined}>
          <span className={styles.compareName}>
            <strong>{entry.company.name}</strong>
            <small>{entry.state === "available" ? period(entry.latest) : "—"}</small>
          </span>
          {entry.state === "available" ? (
            <div className={styles.compareValue}>
              <Num kind="reported" size="md" source="Company reported" value={formatBillions(entry.latest.value)} />
              <div className={styles.barTrack} aria-hidden="true">
                <div className={`${styles.barFill} ${styles.barFillReported}`} style={{ width: `${max > 0 ? (entry.latest.value / max) * 100 : 0}%` }} />
              </div>
            </div>
          ) : (
            <Num kind="unknown" size="sm" source="Not available yet" value="No reviewed Revenue record yet" />
          )}
        </div>
      ))}
    </div>
  );
}

/** Each company's reviewed year sits next to the switcher: the years end in different months. */
function YearsNote({ entries }: { entries: LatestRevenue[] }) {
  const years = entries.flatMap((entry) =>
    entry.state === "available" ? [`${shortCompanyName(entry.company.name)} FY${entry.latest.fiscalYear} (to ${formatDate(entry.latest.endDate)})`] : [],
  );
  if (years.length === 0) return null;
  return (
    <p className={styles.fine}>
      Each company’s latest reviewed year: {years.join(" · ")}. The years end in different months, so they aren’t the same period.
    </p>
  );
}

function factProvenance(entry: AvailableRevenue): Provenance {
  const fact = entry.latest;
  return {
    role: `${entry.company.name} reported`,
    lines: [
      `Revenue, ${period(fact)}`,
      `Form ${fact.form}, filed ${formatDate(fact.filedAt)}`,
      `Accession ${fact.accession}`,
    ],
    href: fact.sourceUrl,
  };
}

/** The opening of the completed Part 1 line: how the company gets paid, condensed. */
function businessSentence(selected: RevenueLessonData["selected"]): string {
  if (!selected) return "";
  try {
    return howItGetsPaidShort(getBusinessModelProfile(selected.ticker));
  } catch {
    return "";
  }
}

/* ---------------- Lesson 2 ---------------- */

/* Every company-dependent part is rendered for all three reviewed companies
   and the chosen one is shown (company-scope.tsx), so switching company is
   instant: no new request, no page load. */

function revenueSentence(entry: AvailableRevenue) {
  return (
    <>
      In FY{entry.latest.fiscalYear}, {shortCompanyName(entry.company.name)} took in{" "}
      <InlineNum kind="reported">{formatBillions(entry.latest.value)}</InlineNum>.
    </>
  );
}

export function V3RevenueLesson({ data }: { data: RevenueLessonData }) {
  const lesson = getLesson("revenue");
  const selected = data.selected;
  const available = data.all.filter((item): item is AvailableRevenue => item.state === "available");
  const hrefs = Object.fromEntries(data.companies.map((company) => [company.slug, `${lesson.href}?company=${company.slug}`]));
  const heroEntries: HeroEntry[] = available.map((entry) => ({
    ticker: entry.company.ticker,
    value: entry.latest.value,
    source: `${entry.company.name} reported · FY${entry.latest.fiscalYear}`,
    note: `came in from customers in one year (${period(entry.latest)})`,
    label: `${entry.company.name}’s FY${entry.latest.fiscalYear} revenue`,
    provenance: factProvenance(entry),
  }));

  if (!selected) {
    return (
      <V3Page>
        <LessonTop lesson={lesson} />
        <Hero>
          <Unavailable>{data.error} FinPath won’t show a guessed number.</Unavailable>
        </Hero>
        <LessonPager conceptId="revenue" completeCurrentOnNext />
      </V3Page>
    );
  }

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <CompanyScope initial={selected}>
        <Hero>
          <CompanyLinks companies={data.companies} hrefs={hrefs} />
          <YearsNote entries={data.all} />
          <div className={styles.heroStack}>
            {/* One number for all three companies, so a switch morphs it in place. */}
            <CompanyRevenueHero entries={heroEntries} />
            {data.all.map((entry) => (
              <ForCompany key={entry.company.ticker} ticker={entry.company.ticker}>
                {entry.state === "available" ? (
                  <NewerFilingNote companyName={entry.company.name} newerFiling={entry.newerFiling} fiscalYear={entry.latest.fiscalYear} />
                ) : (
                  <Unavailable>{entry.message} FinPath won’t show a guessed number.</Unavailable>
                )}
              </ForCompany>
            ))}
          </div>
        </Hero>

        {available.map((entry) => (
          <ForCompany key={entry.company.ticker} ticker={entry.company.ticker}>
            <Section title="One line from the annual filing" tone="white">
              <FactReceipt fact={entry.latest} companyName={entry.company.name} />
            </Section>
          </ForCompany>
        ))}

        <Section title="Same question, three companies" tone="navy">
          {data.companies.map((company) => (
            <ForCompany key={company.ticker} ticker={company.ticker}>
              <RevenueBars entries={data.all} selectedTicker={company.ticker} />
            </ForCompany>
          ))}
          <p className={styles.fine}>Each company’s year ends in a different month, so these years overlap but aren’t identical.</p>
        </Section>

        {data.lessonData ? (
          <WorkItThrough title="Revenue is not cash, profit or value">
            <CompanyRevenueLearning byTicker={data.lessonDataByTicker} part="practice" />
          </WorkItThrough>
        ) : null}

        <Section title="Your line for Part 1, continued" tone="bone">
          {data.all.map((entry) => (
            <ForCompany key={entry.company.ticker} ticker={entry.company.ticker}>
              {entry.state === "available" ? (
                <SayLine
                  conceptId="revenue"
                  company={entry.company}
                  sentence={revenueSentence(entry)}
                  lookAt={[
                    "How much of that money is left after costs. That’s Part 2.",
                    "More than one year, to see a direction. That’s the next lesson.",
                    "Which months each company’s year covers before you compare them.",
                  ]}
                />
              ) : (
                <Unavailable>This line stays empty until the Revenue record loads.</Unavailable>
              )}
            </ForCompany>
          ))}
        </Section>

        <Section title="Keep in mind" tone="white">
          <Notes
            notes={[
              "Revenue is money from sales before any costs are taken out.",
              "A bigger Revenue number isn’t automatically a better business.",
              "Company years end in different months, so comparisons are close, not exact.",
            ]}
            more={data.lessonData ? <CompanyRevenueLearning byTicker={data.lessonDataByTicker} part="detail" /> : undefined}
          />
        </Section>

        <CompanyLessonPager conceptId="revenue" />
      </CompanyScope>
      <NumberKey dataNote="Revenue from each company’s annual 10-K via SEC company facts." />
    </V3Page>
  );
}

/* ---------------- Lesson 3 ---------------- */

export function V3GrowthLesson({ data }: { data: RevenueLessonData }) {
  const lesson = getLesson("revenue-growth");
  const selected = data.selected;
  const entry = data.all.find((item) => item.company.ticker === selected?.ticker);
  const current = entry?.state === "available" ? entry : null;
  const latest = current ? latestGrowth(current) : null;
  const shortName = selected ? shortCompanyName(selected.name) : "the company";
  const history = current
    ? current.growth.filter((row): row is AvailableGrowth => row.state === "available").slice(-5).reverse()
    : [];
  const absRate = (row: AvailableGrowth) => formatRevenueGrowthRate(row.percentageChange).replace(/^[+−]/u, "");

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        {selected ? (
          <CompanySwitcher companies={data.companies} selectedTicker={selected.ticker} hrefFor={(slug) => `${lesson.href}?company=${slug}`} />
        ) : null}
        {current && latest ? (
          <div className={styles.heroStack}>
            <Num kind="calculated" size="xl" source={`FinPath calculated from ${current.company.name}’s filings`} value={formatRevenueGrowthRate(latest.percentageChange)}>
              Revenue in FY{latest.fiscalYear} compared with FY{latest.previous.fiscalYear}
            </Num>
            <NewerFilingNote companyName={current.company.name} newerFiling={current.newerFiling} fiscalYear={latest.fiscalYear} />
          </div>
        ) : (
          <Unavailable>
            {entry?.state === "unavailable" ? entry.message : current ? "There is no earlier year to compare with." : data.error} Growth is not shown as 0%.
          </Unavailable>
        )}
      </Hero>

      {current && latest ? (
        <Section title="This year minus last year, divided by last year" tone="white">
          <Receipt summary={`How we got ${formatRevenueGrowthRate(latest.percentageChange)}`}>
            <ReceiptRow label={`FY${latest.fiscalYear} Revenue`}>
              <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(latest.current.value)} />
            </ReceiptRow>
            <ReceiptRow label={`− FY${latest.previous.fiscalYear} Revenue`}>
              <Num kind="reported" size="sm" source="Company reported" value={formatExactUsd(latest.previous.value)} />
            </ReceiptRow>
            <ReceiptRow label="= Change">
              <Num kind="calculated" size="sm" source="FinPath calculated" value={formatExactUsd(latest.absoluteChange)} />
            </ReceiptRow>
            <ReceiptRow label={`÷ FY${latest.previous.fiscalYear} Revenue, as a percentage`}>
              <Num kind="calculated" size="sm" source="FinPath calculated" value={formatRevenueGrowthRate(latest.percentageChange)} />
            </ReceiptRow>
            <p className={styles.fine}>
              {current.company.name} · FY{latest.fiscalYear}: <SourceLink href={latest.current.sourceUrl}>{latest.current.form} filed {formatDate(latest.current.filedAt)}</SourceLink> ·
              FY{latest.previous.fiscalYear}: <SourceLink href={latest.previous.sourceUrl}>{latest.previous.form} filed {formatDate(latest.previous.filedAt)}</SourceLink>
            </p>
          </Receipt>
        </Section>
      ) : null}

      <Section title={`${shortName} against its own past years`} tone="navy">
        {history.length > 0 ? (
          <div className={styles.tableScroll}>
            <table className={styles.dataTable}>
              <caption className={styles.srOnly}>Year-over-year Revenue change, FinPath calculated</caption>
              <thead>
                <tr>
                  <th scope="col">Year</th>
                  <th scope="col" className={styles.n}>Revenue</th>
                  <th scope="col" className={styles.n}>Change vs the year before</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.fiscalYear}>
                    <td>FY{row.fiscalYear}</td>
                    <td className={styles.n}>{formatBillions(row.current.value)}</td>
                    <td className={`${styles.n} ${styles.calcCell}`}>{formatRevenueGrowthRate(row.percentageChange)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Unavailable>Not enough years to compare.</Unavailable>
        )}
        <h3 className={styles.subTitle}>The other companies’ latest year</h3>
        <ul className={styles.plainList}>
          {data.all
            .filter((item) => item.company.ticker !== selected?.ticker)
            .map((item) => {
              const row = item.state === "available" ? latestGrowth(item) : null;
              return (
                <li key={item.company.ticker}>
                  <b>{item.company.name}</b>:{" "}
                  {row ? (
                    <>
                      <InlineNum kind="calculated">{formatRevenueGrowthRate(row.percentageChange)}</InlineNum> in FY{row.fiscalYear} (year ended {formatDate(row.current.endDate)})
                    </>
                  ) : (
                    <span className={styles.notFilled}>not available yet</span>
                  )}
                </li>
              );
            })}
        </ul>
      </Section>

      {data.lessonData?.overview ? (
        <WorkItThrough title="Pick any two years and read the change">
          <RevenueHistory overview={data.lessonData.overview} reviewedPresentation={data.lessonData.reviewedRevenue} part="practice" />
        </WorkItThrough>
      ) : null}

      <Section title="Your line for Part 1, complete" tone="bone">
        {businessSentence(selected) && current && latest ? (
          <SayLine
            conceptId="revenue-growth"
            company={selected}
            sentence={
              <BusinessLine
                opener={businessSentence(selected)}
                revenue={latest.current.value}
                fiscalYear={latest.fiscalYear}
                growthPercent={latest.percentageChange}
              />
            }
            lookAt={[
              "Several years in a row, not just the latest one.",
              "Whether one unusual year makes the change look bigger or smaller.",
              "Growth of a similar company over a similar period.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until the business description and two years of Revenue load.</Unavailable>
        )}
      </Section>

      <Section title="Keep in mind" tone="white">
        <Notes
          notes={[
            "Growth compares two years. It doesn’t predict the next one.",
            "A small company can grow faster in percent while adding fewer dollars.",
            "Growth in Revenue says nothing yet about profit. That’s Part 2.",
          ]}
          more={
            data.lessonData?.overview ? (
              <RevenueHistory overview={data.lessonData.overview} reviewedPresentation={data.lessonData.reviewedRevenue} part="detail" />
            ) : undefined
          }
        />
      </Section>

      <LessonPager conceptId="revenue-growth" companySlug={selected?.slug} />
      <NumberKey dataNote="Revenue from each company’s annual 10-K filings via SEC company facts. Change is calculated by FinPath." />
    </V3Page>
  );
}
