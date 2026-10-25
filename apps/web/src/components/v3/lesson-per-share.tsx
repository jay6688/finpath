import { EpsShareCountLearning } from "@/components/eps-share-count-learning";
import { MarketCapLearning } from "@/components/market-cap-learning";
import { PeRatioLearning } from "@/components/pe-ratio-learning";
import { getLesson, type ConceptId } from "@/lib/lesson-catalog";
import type { PerShareLessonData } from "@/lib/v3-data-c";

import { formatDate, formatExactCount, formatExactUsd, formatShareBillions } from "./format";
import { LessonPager } from "./pager";
import { MarketCapLab, PeLab } from "./price-labs";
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
  shortCompanyName,
} from "./ui";
import styles from "./v3.module.css";

function Switcher({ data, conceptId }: { data: PerShareLessonData; conceptId: ConceptId }) {
  const lesson = getLesson(conceptId);
  return data.selected ? (
    <CompanySwitcher companies={data.companies} selectedTicker={data.selected.ticker} hrefFor={(slug) => `${lesson.href}?company=${slug}`} />
  ) : null;
}

function Missing({ message }: { message: string | null | undefined }) {
  return <Unavailable>{message ?? "This record is unavailable right now."} FinPath won’t show a guessed number.</Unavailable>;
}

const dataNote = "Annual 10-K filings via SEC company facts. FinPath shows no market prices; any price here is one you chose.";

/* ---------------- Lesson 12 · EPS ---------------- */

export function V3EpsLesson({ data }: { data: PerShareLessonData }) {
  const lesson = getLesson("eps-and-share-count");
  const eps = data.eps?.state === "available" ? data.eps.response : null;
  const shares = data.shares?.state === "available" ? data.shares.response : null;
  const name = data.selected ? shortCompanyName(data.selected.name) : "the company";
  const s = eps?.statement;

  return (
    <V3Page>
      <LessonTop lesson={lesson} />
      <Hero>
        <Switcher data={data} conceptId="eps-and-share-count" />
        {s ? (
          <div className={styles.heroStack}>
            <Num kind="reported" size="xl" source={`${eps.company.name} reported · FY${s.fiscalYear} diluted EPS`} value={`$${s.dilutedEps.value}`}>
              of net income for each share, averaged over the year
            </Num>
          </div>
        ) : (
          <Missing message={data.eps?.state === "unavailable" ? data.eps.message : data.error} />
        )}
      </Hero>

      {eps && s ? (
        <Section label="How we got this number" title="Net income, shared across the average number of shares." tone="white">
          <Receipt>
            <ReceiptRow label={s.earningsNumerator.reportedLabel}>
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactUsd(s.earningsNumerator.value)} />
            </ReceiptRow>
            <ReceiptRow label={`÷ ${s.dilutedWeightedAverageShares.reportedLabel}`}>
              <Num kind="reported" size="sm" source={`${name} reported`} value={formatExactCount(s.dilutedWeightedAverageShares.value)} />
            </ReceiptRow>
            <ReceiptRow label="= FinPath check, rounded to two places">
              <Num kind="calculated" size="sm" source="FinPath calculated" value={`$${s.dilutedVerification.roundedResult}`}>
                {s.dilutedVerification.matchesReported ? "Matches the EPS the company reported" : "Does not match the reported EPS"}
              </Num>
            </ReceiptRow>
            <p className={styles.fine}>
              {eps.company.name} · FY{s.fiscalYear} ended {formatDate(s.endDate)} · Form {s.form} filed {formatDate(s.filedAt)} · accession{" "}
              {s.accession} · <SourceLink href={s.sourceUrl}>SEC filing</SourceLink>
            </p>
          </Receipt>
        </Section>
      ) : null}

      {s ? (
        <Section label="Compare" title="Basic and diluted, same company, same year." tone="navy">
          <div className={styles.compareRows}>
            {(
              [
                ["Basic EPS", s.basicEps.value, s.basicWeightedAverageShares.value, "shares actually out, on average"],
                ["Diluted EPS", s.dilutedEps.value, s.dilutedWeightedAverageShares.value, "plus shares that awards and options could add"],
              ] as const
            ).map(([label, value, count, note]) => (
              <div key={label} className={styles.compareRow}>
                <span className={styles.compareName}>
                  <strong>{label}</strong>
                  <small>{note}</small>
                </span>
                <span className={styles.pairRow}>
                  <Num kind="reported" size="md" source={`${name} reported`} value={`$${value}`} />
                  <Num kind="reported" size="sm" source="Average shares" value={formatShareBillions(count)} />
                </span>
              </div>
            ))}
          </div>
          <p className={styles.fine}>Same net income. More shares in the average means a little less for each one.</p>
        </Section>
      ) : null}

      {eps && shares ? (
        <WorkItThrough title="Switch the share count and watch EPS">
          <EpsShareCountLearning part="practice" response={eps} sharesOutstanding={shares} />
        </WorkItThrough>
      ) : null}

      <Section label="What you can say now" title="Your line for Part 5, started." tone="bone">
        {s ? (
          <SayLine
            conceptId="eps-and-share-count"
            company={data.selected}
            sentence={
              <>
                In FY{s.fiscalYear}, {name} earned <InlineNum kind="reported">${s.dilutedEps.value}</InlineNum> per diluted share.
              </>
            }
            lookAt={[
              "EPS over several years, to see whether earnings or the share count moved it.",
              "Whether the share count is shrinking (buybacks) or growing (new shares).",
              "Basic next to diluted. A wide gap means many shares could still be added.",
            ]}
          />
        ) : (
          <Unavailable>This line stays empty until reviewed EPS loads.</Unavailable>
        )}
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "EPS is net income divided by the average number of shares over the year.",
            "It isn’t the share price, a dividend, or cash per share.",
            "The count of shares on one day is a different number. That’s the next lesson.",
          ]}
          more={eps && shares ? <EpsShareCountLearning part="detail" response={eps} sharesOutstanding={shares} /> : undefined}
        />
      </Section>

      <LessonPager conceptId="eps-and-share-count" companySlug={data.selected?.slug} />
      <NumberKey dataNote={dataNote} />
    </V3Page>
  );
}

/* ---------------- Lesson 13 · Market cap ---------------- */

export function V3MarketCapLesson({ data }: { data: PerShareLessonData }) {
  const lesson = getLesson("market-cap");
  const shares = data.shares?.state === "available" ? data.shares.response : null;
  const name = data.selected ? shortCompanyName(data.selected.name) : undefined;

  return (
    <V3Page>
      <LessonTop lesson={lesson} companyShortName={name} />
      <Hero>
        <Switcher data={data} conceptId="market-cap" />
        {shares ? null : <Missing message={data.shares?.state === "unavailable" ? data.shares.message : data.error} />}
      </Hero>
      {shares ? (
        <MarketCapLab
          key={`${shares.company.ticker}:${shares.fact.accession}`}
          response={shares}
          more={<MarketCapLearning part="detail" response={shares} />}
        />
      ) : null}
      <LessonPager conceptId="market-cap" companySlug={data.selected?.slug} />
      <NumberKey dataNote={dataNote} />
    </V3Page>
  );
}

/* ---------------- Lesson 14 · P/E ---------------- */

export function V3PeLesson({ data }: { data: PerShareLessonData }) {
  const lesson = getLesson("pe-ratio");
  const eps = data.eps?.state === "available" ? data.eps.response : null;
  const name = data.selected ? shortCompanyName(data.selected.name) : undefined;

  return (
    <V3Page>
      <LessonTop lesson={lesson} companyShortName={name} />
      <Hero>
        <Switcher data={data} conceptId="pe-ratio" />
        {eps ? null : <Missing message={data.eps?.state === "unavailable" ? data.eps.message : data.error} />}
      </Hero>
      {eps ? (
        <PeLab
          key={`${eps.company.ticker}:${eps.statement.accession}`}
          response={eps}
          more={<PeRatioLearning part="detail" response={eps} />}
        />
      ) : null}
      <LessonPager conceptId="pe-ratio" companySlug={data.selected?.slug} />
      <NumberKey dataNote={dataNote} />
    </V3Page>
  );
}
