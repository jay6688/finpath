import { BusinessModelLearning } from "@/components/business-model-learning";
import { formatBillions, formatDate } from "@/components/v3/format";
import { getLesson } from "@/lib/lesson-catalog";
import type { BusinessModelData } from "@/lib/v3-data";

import { howItGetsPaid, plainPaths } from "./business-sentences";
import { LessonPager } from "./pager";
import {
  CompanySwitcher,
  Hero,
  LessonTop,
  Notes,
  NumberKey,
  Num,
  Receipt,
  SayLine,
  Section,
  SourceLink,
  V3Page,
  WorkItThrough,
  shortCompanyName,
} from "./ui";
import styles from "./v3.module.css";

export function V3BusinessModelLesson({ data }: { data: BusinessModelData }) {
  const lesson = getLesson("business-model");
  const { profile, trace } = data.selected;
  const company = profile.company;

  return (
    <V3Page>
      <LessonTop lesson={lesson} companyShortName={shortCompanyName(company.name)} />

      <Hero>
        <CompanySwitcher
          companies={data.companies}
          selectedTicker={company.ticker}
          hrefFor={(slug) => `${lesson.href}?company=${slug}`}
        />
        <ol className={styles.paths} aria-label={`How money reaches ${company.name}`}>
          {plainPaths(profile, trace).map((path) => (
            <li key={path.id} className={styles.path}>
              <span className={styles.pathCell}>
                <small>Who pays</small>
                <strong>{path.payer}</strong>
              </span>
              <span className={styles.arrow} aria-hidden="true">→</span>
              <span className={styles.pathCell}>
                <small>What they get</small>
                <strong>{path.gets}</strong>
              </span>
              <span className={styles.arrow} aria-hidden="true">→</span>
              <span className={styles.pathCell}>
                <small>How they pay</small>
                <strong>{path.pays}</strong>
              </span>
            </li>
          ))}
        </ol>
        <div className={styles.pathsEnd}>
          {data.revenue.state === "available" ? (
            <Num
              kind="reported"
              size="md"
              source={`${company.ticker} reported · FY${data.revenue.fact.fiscalYear} Revenue`}
              value={formatBillions(data.revenue.fact.value)}
            />
          ) : (
            <Num kind="unknown" size="md" source="Revenue" value="Not available yet" />
          )}
          <p>
            Every path above ends here. The filing describes these paths but doesn’t say how much each
            one brings in, so they’re drawn the same size.
          </p>
        </div>
      </Hero>

      <Section label="Compare" title="Three companies, three different ways to get paid." tone="white">
        <div className={styles.threeWays}>
          {data.all.map(({ profile: other, trace: otherTrace }) => (
            <article
              key={other.company.ticker}
              className={styles.way}
              data-selected={other.company.ticker === company.ticker ? "" : undefined}
            >
              <h3>{other.company.name}</h3>
              <p className={styles.waySentence}>{howItGetsPaid(other)}</p>
              <details className={styles.wayDetails}>
                <summary>Who pays, and how ({otherTrace.paths.length})</summary>
                <ul>
                  {plainPaths(other, otherTrace).map((path) => (
                    <li key={path.id}>
                      <b>{path.payer}</b>: {path.gets.charAt(0).toLowerCase() + path.gets.slice(1)} — {path.pays.toLowerCase()}
                    </li>
                  ))}
                </ul>
              </details>
            </article>
          ))}
        </div>
      </Section>

      <WorkItThrough title="How the filing groups the business, and a quick check">
        <BusinessModelLearning key={`${company.ticker}:${profile.filing.accession}`} profile={profile} part="practice" />
      </WorkItThrough>

      <Section label="What you can say now" title="Your first checkup line, started." tone="bone">
        <SayLine
          conceptId="business-model"
          company={company}
          sentence={howItGetsPaid(profile)}
          lookAt={[
            "Which payments happen once (a purchase) and which repeat (a subscription or a fee).",
            "Whether most paths depend on one product or one kind of customer.",
            "How much each path brings in. That needs the Revenue numbers, not this description.",
          ]}
        />
        <Receipt summary="Where this comes from">
          <p className={styles.fine}>
            {company.name} · Form {profile.filing.form} for FY{profile.filing.fiscalYear}, filed{" "}
            {formatDate(profile.filing.filedAt)} · {profile.filing.primarySection} ·{" "}
            <SourceLink href={profile.filing.sourceUrl}>SEC filing</SourceLink>
          </p>
          {profile.evidence.map((item) => (
            <div key={item.id} className={styles.receiptRow}>
              <span><b>{item.topic}.</b> {item.paraphrasedFinding}</span>
              <span className={styles.fine}>{item.section}</span>
            </div>
          ))}
        </Receipt>
      </Section>

      <Section label="Keep in mind" title="Three things." tone="white">
        <Notes
          notes={[
            "This lesson shows how money arrives, not how much each path brings in.",
            "A product you know well isn’t proof that the business is doing well.",
            "These descriptions restate the company’s own annual filing in plain words.",
          ]}
          more={<BusinessModelLearning key={`detail:${company.ticker}:${profile.filing.accession}`} profile={profile} part="detail" />}
        />
      </Section>

      <LessonPager conceptId="business-model" companySlug={company.slug} />
      <NumberKey dataNote="Business descriptions from each company’s 10-K, put in plain words by FinPath. Revenue from SEC company facts." />
    </V3Page>
  );
}
