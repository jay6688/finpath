import { capabilityLabels, dataStateLabel, formatBillions, formatDate } from "@/components/v3/format";
import type { HomeData } from "@/lib/v3-data";

import { CheckupProgress, LessonParts, PrimaryCta } from "./progress";
import { NewerFilingNote, NumberKey, Num, V3Page } from "./ui";
import styles from "./v3.module.css";

const capabilityKeys = Object.keys(capabilityLabels) as (keyof typeof capabilityLabels)[];

export function V3Home({ data }: { data: HomeData }) {
  const apple = data.apple?.state === "available" ? data.apple : null;

  return (
    <V3Page>
      <section className={styles.homeHero} aria-labelledby="home-hero">
        {apple ? (
          <Num
            kind="reported"
            size="xl"
            source={`${apple.company.name} reported · FY${apple.latest.fiscalYear}`}
            value={formatBillions(apple.latest.value)}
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

      <section className={`${styles.section} ${styles.tone_white}`} aria-labelledby="home-goal">
        <div className={styles.sectionInner}>
          <p className={styles.sectionLabel}>Where you’ll end up</p>
          <h2 id="home-goal" className={styles.sectionTitle}>A five-line checkup of Apple, written by you.</h2>
          <p className={styles.lede}>
            Each part of the course fills one line with facts from Apple’s own filing. In the last
            lesson you add your view to each line.
          </p>
          <CheckupProgress />
        </div>
      </section>

      <section className={`${styles.section} ${styles.tone_navy}`} id="lessons" aria-labelledby="home-lessons">
        <div className={styles.sectionInner}>
          <p className={styles.sectionLabel}>15 lessons · 5 parts</p>
          <h2 id="home-lessons" className={styles.sectionTitle}>Every lesson is a question you’d actually ask.</h2>
          <LessonParts />
        </div>
      </section>

      <section className={`${styles.section} ${styles.tone_bone}`} aria-labelledby="home-companies">
        <div className={styles.sectionInner}>
          <p className={styles.sectionLabel}>Companies</p>
          <h2 id="home-companies" className={styles.sectionTitle}>Three companies, checked by hand.</h2>
          <p className={styles.lede}>
            Apple has every record the course uses. Microsoft and Walmart are there for comparison
            where their records have been checked; elsewhere they show as not available yet.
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
        <h1 className={styles.lessonTitle}>Fifteen questions, one company, your own checkup.</h1>
        <p className={styles.lede}>
          Each part answers one question about Apple with numbers from its own filing. Finish with a
          five-line checkup you write yourself.
        </p>
        <div style={{ marginTop: "1.25rem" }}>
          <PrimaryCta />
        </div>
      </div>
      <section className={`${styles.section} ${styles.tone_navy}`} aria-label="All lessons">
        <div className={styles.sectionInner}>
          <LessonParts showGoals />
        </div>
      </section>
      <section className={`${styles.section} ${styles.tone_white}`} aria-labelledby="learn-goal">
        <div className={styles.sectionInner}>
          <p className={styles.sectionLabel}>Where you’ll end up</p>
          <h2 id="learn-goal" className={styles.sectionTitle}>Your five-line checkup</h2>
          <CheckupProgress />
        </div>
      </section>
      <NumberKey />
    </V3Page>
  );
}
