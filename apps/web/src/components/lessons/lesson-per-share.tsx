import type { ReactNode } from "react";

import { EpsShareCountLearning } from "@/components/eps-share-count-learning";
import { MarketCapLearning } from "@/components/market-cap-learning";
import { Block, FilingLine, Fine, KeepInMind, MoreDetail, PaperKey, Practice, Receipt, StepsAsText, Table, Unavailable } from "@/components/paper/below";
import { CompanySwitch } from "@/components/paper/company-choice";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { PeRatioLearning } from "@/components/pe-ratio-learning";
import { formatDate, formatExactCount, formatExactUsd, formatShareBillions, shortCompanyName } from "@/components/v3/format";
import type { CompanyEarningsPerShare } from "@/lib/api";
import { getLesson, type ConceptId } from "@/lib/lesson-catalog";
import { loadSheet, plans } from "@/lib/lesson-scenes/build";
import type { CheckupSheet, LessonPlan } from "@/lib/lesson-scenes/types";
import type { PerShareLessonData } from "@/lib/v3-data-c";

import { MarketCapPractice, PePractice, SharesReceipt } from "./price-practice";

const dataNote = "Annual 10-K filings via SEC company facts. FinPath shows no market prices; any price here is one you chose.";

function PerSharePage({
  id,
  data,
  plan,
  message,
  sheet,
  children,
}: {
  id: ConceptId;
  data: PerShareLessonData;
  plan: LessonPlan | null;
  /** Why there is nothing to show, when there isn't. */
  message: string | null | undefined;
  sheet?: Promise<CheckupSheet>;
  children: ReactNode;
}) {
  return (
    <LessonPage
      id={id}
      companySlug={data.selected?.slug}
      player={
        <PaperLesson
          {...playerProps(id, data.selected)}
          plan={plan}
          sheet={sheet}
          switcher={data.selected ? <CompanySwitch companies={data.companies} selected={data.selected} href={getLesson(id).href} /> : undefined}
          unavailable={<Unavailable>{message ?? data.error ?? "This record is unavailable right now."} FinPath won’t show a guessed number.</Unavailable>}
        />
      }
    >
      {children}
    </LessonPage>
  );
}

/** Diluted EPS worked out again from the two reported numbers behind it. */
function EpsReceipt({ response }: { response: CompanyEarningsPerShare }) {
  const { statement, company } = response;
  const check = statement.dilutedVerification;
  return (
    <Receipt
      title={`How we got $${statement.dilutedEps.value}`}
      rows={[
        { ev: "reported", label: statement.earningsNumerator.reportedLabel, value: formatExactUsd(statement.earningsNumerator.value) },
        { ev: "reported", label: `÷ ${statement.dilutedWeightedAverageShares.reportedLabel}`, value: formatExactCount(statement.dilutedWeightedAverageShares.value) },
        {
          ev: "calculated",
          label: "= FinPath check, rounded to two places",
          note: check.matchesReported ? "Matches the EPS the company reported" : "Does not match the reported EPS",
          value: `$${check.roundedResult}`,
        },
      ]}
    >
      <FilingLine company={company.name} when={`FY${statement.fiscalYear} ended ${formatDate(statement.endDate)}`} filing={statement} />
    </Receipt>
  );
}

/* ---------------- Lesson 12 · EPS ---------------- */

export function EpsLesson({ data }: { data: PerShareLessonData }) {
  const eps = data.eps?.state === "available" ? data.eps.response : null;
  const shares = data.shares?.state === "available" ? data.shares.response : null;
  const statement = eps?.statement;
  const plan = plans.eps(data);
  return (
    <PerSharePage id="eps-and-share-count" data={data} plan={plan} message={data.eps?.state === "unavailable" ? data.eps.message : null}>
      <KeepInMind
        notes={[
          "EPS is net income divided by the average number of shares over the year.",
          "It isn’t the share price, a dividend, or cash per share.",
          "The count of shares on one day is a different number. That’s the next lesson.",
        ]}
        lookAt={[
          "EPS over several years, to see whether earnings or the share count moved it.",
          "Whether the share count is shrinking (buybacks) or growing (new shares).",
          "Basic next to diluted. A wide gap means many shares could still be added.",
        ]}
      />
      <Block title="Where the numbers come from">
        {eps && statement ? (
          <>
            <EpsReceipt response={eps} />
            <Table
              title="Basic and diluted, same company, same year"
              head={["", "■ EPS", "■ Average shares"]}
              rows={[
                [<>Basic EPS<small>shares actually out, on average</small></>, `$${statement.basicEps.value}`, formatShareBillions(statement.basicWeightedAverageShares.value)],
                [
                  <>Diluted EPS<small>plus shares that awards and options could add</small></>,
                  `$${statement.dilutedEps.value}`,
                  formatShareBillions(statement.dilutedWeightedAverageShares.value),
                ],
              ]}
            >
              <Fine>Same net income. More shares in the average means a little less for each one.</Fine>
            </Table>
          </>
        ) : null}
        <PaperKey note={dataNote} />
      </Block>
      <Folds>
        {eps && shares ? (
          <>
            <Practice title="Switch the share count and watch EPS">
              <EpsShareCountLearning key={eps.company.ticker} part="practice" response={eps} sharesOutstanding={shares} />
            </Practice>
            <MoreDetail>
              <EpsShareCountLearning key={eps.company.ticker} part="detail" response={eps} sharesOutstanding={shares} />
            </MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </PerSharePage>
  );
}

/* ---------------- Lesson 13 · Market cap ---------------- */

export function MarketCapLesson({ data }: { data: PerShareLessonData }) {
  const shares = data.shares?.state === "available" ? data.shares.response : null;
  const plan = plans.marketCap(data);
  return (
    <PerSharePage id="market-cap" data={data} plan={plan} message={data.shares?.state === "unavailable" ? data.shares.message : null}>
      <KeepInMind
        notes={[
          "The price is yours. FinPath doesn’t show real share prices.",
          "Shares outstanding is a count on one day, not the average used for EPS.",
          "A bigger total isn’t automatically better, and a smaller one isn’t automatically worse.",
        ]}
        lookAt={[
          "The date of the share count next to the date of any price you compare it with.",
          "Whether the share count is rising or falling over several years.",
          "What the company earns for that total. That’s the next lesson.",
        ]}
      />
      <Block title="Where the numbers come from">
        {shares ? <SharesReceipt response={shares} /> : null}
        <PaperKey note={dataNote} />
      </Block>
      <Folds>
        {shares ? (
          <>
            <Practice title="Change the price, keep the shares"><MarketCapPractice key={shares.company.ticker} response={shares} /></Practice>
            <MoreDetail><MarketCapLearning key={shares.company.ticker} part="detail" response={shares} /></MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </PerSharePage>
  );
}

/* ---------------- Lesson 14 · P/E ---------------- */

export function PeLesson({ data }: { data: PerShareLessonData }) {
  const eps = data.eps?.state === "available" ? data.eps.response : null;
  const plan = plans.pe(data);
  const message = data.eps?.state === "unavailable" ? data.eps.message : eps ? `${shortCompanyName(eps.company.name)}’s earnings per share are zero or negative, so there is no P/E.` : null;
  return (
    <PerSharePage id="pe-ratio" data={data} plan={plan} message={message} sheet={loadSheet()}>
      <KeepInMind
        notes={[
          "The price is yours. FinPath doesn’t show real share prices.",
          "P/E is not the number of years it takes to earn your money back.",
          "A higher P/E isn’t automatically expensive, and a lower one isn’t automatically cheap.",
        ]}
        lookAt={[
          "The same company at other prices, using the same kind of EPS.",
          "Whether this year’s earnings were unusual. A one-off year changes the multiple.",
          "Other companies’ P/E only when their earnings are measured the same way.",
        ]}
      />
      <Block title="Where the numbers come from">
        {eps ? <EpsReceipt response={eps} /> : null}
        <PaperKey note={dataNote} />
      </Block>
      <Folds>
        {eps ? (
          <>
            <Practice title="The price changes. The earnings per share doesn’t"><PePractice key={eps.company.ticker} response={eps} /></Practice>
            <MoreDetail><PeRatioLearning key={eps.company.ticker} part="detail" response={eps} /></MoreDetail>
          </>
        ) : null}
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </PerSharePage>
  );
}
