import { RevenueHistory } from "@/components/revenue-history";
import {
  Block, FilingLine, Fine, KeepInMind, MoreDetail, NewerFilingNote, PaperKey, Practice, Receipt, SourceLink, StepsAsText, Table, Unavailable, type Row,
} from "@/components/paper/below";
import { ChosenLesson, CompanyScope, CompanySwitch, ForCompany } from "@/components/paper/company-choice";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { dataStateLabel, formatBillions, formatDate, formatExactUsd, shortCompanyName } from "@/components/v3/format";
import type { AnnualFinancialFact } from "@/lib/api";
import { formatRevenueGrowthRate, type RevenueGrowthRow } from "@/lib/history-insight";
import { getLesson } from "@/lib/lesson-catalog";
import { loadSheet, plans } from "@/lib/lesson-scenes/build";
import { latestGrowth, type AvailableRevenue } from "@/lib/lesson-scenes/part1";
import type { LatestRevenue, RevenueLessonData } from "@/lib/v3-data";

import { ChosenRevenueLearning } from "./chosen-revenue-learning";

const period = (fact: AnnualFinancialFact) => `FY${fact.fiscalYear} · ${formatDate(fact.startDate)} – ${formatDate(fact.endDate)}`;

/** Each company's latest checked year in one table; the years end in different months. */
function threeCompanies(entries: LatestRevenue[]): Row[] {
  return entries.map((entry) =>
    entry.state === "available"
      ? { ev: "reported", label: entry.company.name, note: period(entry.latest), value: formatBillions(entry.latest.value) }
      : { ev: "none", label: entry.company.name, value: "No reviewed Revenue record yet" },
  );
}

/* ---------------- Lesson 2 ---------------- */

/* Every company-dependent part is rendered for all three reviewed companies
   and the chosen one is shown (company-choice.tsx), so switching company is
   instant: no new request, no page load. */
export function RevenueLesson({ data }: { data: RevenueLessonData }) {
  const { selected } = data;
  if (!selected) {
    return (
      <LessonPage
        id="revenue"
        completes="revenue"
        player={<PaperLesson {...playerProps("revenue")} plan={null} unavailable={<Unavailable>{data.error} FinPath won’t show a guessed number.</Unavailable>} />}
      >
        <RevenueNotes />
      </LessonPage>
    );
  }
  const byTicker = plans.revenue(data);
  const missing = Object.fromEntries(
    data.all.flatMap((entry) =>
      entry.state === "available" ? [] : [[entry.company.ticker, <Unavailable key={entry.company.ticker}>{entry.message} FinPath won’t show a guessed number.</Unavailable>]],
    ),
  );
  return (
    <CompanyScope initial={selected}>
      <LessonPage
        id="revenue"
        companySlug={selected.slug}
        completes="revenue"
        player={
          <ChosenLesson
            {...playerProps("revenue", selected)}
            plans={byTicker}
            missing={missing}
            switcher={<CompanySwitch companies={data.companies} selected={selected} href={getLesson("revenue").href} />}
          />
        }
      >
        <RevenueNotes />
        <Block title="Where the numbers come from">
          {data.all.map((entry) => (
            <ForCompany key={entry.company.ticker} ticker={entry.company.ticker}>
              {entry.state === "available" ? (
                <>
                  <NewerFilingNote companyName={entry.company.name} newerFiling={entry.newerFiling} fiscalYear={entry.latest.fiscalYear} />
                  <Receipt
                    title={`How we got ${formatBillions(entry.latest.value)}`}
                    rows={[
                      { ev: "reported", label: "Revenue, exactly as reported", value: formatExactUsd(entry.latest.value) },
                      { label: "Shown in billions", note: `${formatExactUsd(entry.latest.value)} ÷ 1,000,000,000`, value: formatBillions(entry.latest.value, 2) },
                    ]}
                  >
                    <FilingLine company={entry.company.name} when={period(entry.latest)} filing={entry.latest} />
                    <Fine>{dataStateLabel[entry.dataState]}.</Fine>
                  </Receipt>
                </>
              ) : (
                <Unavailable>{entry.message} FinPath won’t show a guessed number.</Unavailable>
              )}
            </ForCompany>
          ))}
          <Receipt title="Same question, three companies" rows={threeCompanies(data.all)}>
            <Fine>Each company’s year ends in a different month, so these years overlap but aren’t the same period.</Fine>
          </Receipt>
          <PaperKey note="Revenue from each company’s annual 10-K via SEC company facts." />
        </Block>
        <Folds>
          {data.lessonData ? (
            <Practice title="Revenue is not cash, profit or value">
              <ChosenRevenueLearning byTicker={data.lessonDataByTicker} part="practice" />
            </Practice>
          ) : null}
          {data.lessonData ? <MoreDetail><ChosenRevenueLearning byTicker={data.lessonDataByTicker} part="detail" /></MoreDetail> : null}
          {data.companies.map(({ ticker }) => {
            const plan = byTicker[ticker];
            return plan ? <ForCompany key={ticker} ticker={ticker}><StepsAsText plan={plan} /></ForCompany> : null;
          })}
        </Folds>
      </LessonPage>
    </CompanyScope>
  );
}

function RevenueNotes() {
  return (
    <KeepInMind
      notes={[
        "Revenue is money from sales before any costs are taken out.",
        "A bigger Revenue number isn’t automatically a better business.",
        "Company years end in different months, so comparisons are close, not exact.",
      ]}
      lookAt={[
        "How much of that money is left after costs. That’s Part 2.",
        "More than one year, to see a direction. That’s the next lesson.",
        "Which months each company’s year covers before you compare them.",
      ]}
    />
  );
}

/* ---------------- Lesson 3 ---------------- */

type AvailableGrowth = Extract<RevenueGrowthRow, { state: "available" }>;

export function GrowthLesson({ data }: { data: RevenueLessonData }) {
  const { selected } = data;
  const entry = data.all.find((item) => item.company.ticker === selected?.ticker);
  const current: AvailableRevenue | null = entry?.state === "available" ? entry : null;
  const latest = current ? latestGrowth(current) : null;
  const plan = plans.growth(data);
  const history = current?.growth.filter((row): row is AvailableGrowth => row.state === "available").slice(-5).reverse() ?? [];
  const others = data.all.filter((item) => item.company.ticker !== selected?.ticker);
  return (
    <LessonPage
      id="revenue-growth"
      companySlug={selected?.slug}
      player={
        <PaperLesson
          {...playerProps("revenue-growth", selected)}
          plan={plan}
          sheet={loadSheet()}
          switcher={selected ? <CompanySwitch companies={data.companies} selected={selected} href={getLesson("revenue-growth").href} /> : undefined}
          unavailable={
            <Unavailable>
              {entry?.state === "unavailable" ? entry.message : current ? "There is no earlier year to compare with." : data.error} Growth is not shown as 0%.
            </Unavailable>
          }
        />
      }
    >
      <KeepInMind
        notes={[
          "Growth compares two years. It doesn’t predict the next one.",
          "A small company can grow faster in percent while adding fewer dollars.",
          "Growth in Revenue says nothing yet about profit. That’s Part 2.",
        ]}
        lookAt={[
          "Several years in a row, not just the latest one.",
          "Whether one unusual year makes the change look bigger or smaller.",
          "Growth of a similar company over a similar period.",
        ]}
      />
      <Block title="Where the numbers come from">
        {current && latest ? (
          <>
            <NewerFilingNote companyName={current.company.name} newerFiling={current.newerFiling} fiscalYear={latest.fiscalYear} />
            <Receipt
              title={`How we got ${formatRevenueGrowthRate(latest.percentageChange)}`}
              rows={[
                { ev: "reported", label: `FY${latest.fiscalYear} Revenue`, value: formatExactUsd(latest.current.value) },
                { ev: "reported", label: `− FY${latest.previous.fiscalYear} Revenue`, value: formatExactUsd(latest.previous.value) },
                { ev: "calculated", label: "= Change", value: formatExactUsd(latest.absoluteChange) },
                { ev: "calculated", label: `÷ FY${latest.previous.fiscalYear} Revenue, as a percentage`, value: formatRevenueGrowthRate(latest.percentageChange) },
              ]}
            >
              <Fine>
                {current.company.name} · FY{latest.fiscalYear}: <SourceLink href={latest.current.sourceUrl}>{latest.current.form} filed {formatDate(latest.current.filedAt)}</SourceLink>{" "}
                · FY{latest.previous.fiscalYear}: <SourceLink href={latest.previous.sourceUrl}>{latest.previous.form} filed {formatDate(latest.previous.filedAt)}</SourceLink>
              </Fine>
              <Fine>{dataStateLabel[current.dataState]}.</Fine>
            </Receipt>
          </>
        ) : null}
        {current && history.length > 0 ? (
          <Table
            title={`${shortCompanyName(current.company.name)} against its own past years`}
            head={["Year", "■ Revenue", "▲ Change"]}
            rows={history.map((row) => [`FY${row.fiscalYear}`, formatBillions(row.current.value), formatRevenueGrowthRate(row.percentageChange)])}
          >
            <Fine>Each change compares Revenue with the year before.</Fine>
          </Table>
        ) : (
          <Unavailable>Not enough years to compare.</Unavailable>
        )}
        <Receipt
          title="The other companies’ latest year"
          rows={others.map((item): Row => {
            const row = item.state === "available" ? latestGrowth(item) : null;
            return row
              ? { ev: "calculated", label: item.company.name, note: `FY${row.fiscalYear}, year ended ${formatDate(row.current.endDate)}`, value: formatRevenueGrowthRate(row.percentageChange) }
              : { ev: "none", label: item.company.name, value: "Not available yet" };
          })}
        />
        <PaperKey note="Revenue from each company’s annual 10-K filings via SEC company facts. Change is calculated by FinPath." />
      </Block>
      <Folds>
        {data.lessonData?.overview ? (
          <>
            <Practice title="Pick any two years and read the change">
              <RevenueHistory overview={data.lessonData.overview} reviewedPresentation={data.lessonData.reviewedRevenue} part="practice" />
            </Practice>
            <MoreDetail>
              <RevenueHistory overview={data.lessonData.overview} reviewedPresentation={data.lessonData.reviewedRevenue} part="detail" />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </LessonPage>
  );
}
