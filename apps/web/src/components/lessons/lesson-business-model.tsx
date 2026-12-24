import { Fragment } from "react";

import { BusinessModelLearning } from "@/components/business-model-learning";
import { Block, Fine, KeepInMind, Minor, MoreDetail, PaperKey, Practice, Receipt, SourceLink, StepsAsText } from "@/components/paper/below";
import { CompanySwitch } from "@/components/paper/company-choice";
import { Folds, LessonPage, playerProps } from "@/components/paper/lesson-page";
import { PaperLesson } from "@/components/paper/paper-lesson";
import { howItGetsPaid, plainPaths } from "@/components/v3/business-sentences";
import { formatDate, formatExactUsd } from "@/components/v3/format";
import { getLesson } from "@/lib/lesson-catalog";
import { plans } from "@/lib/lesson-scenes/build";
import type { BusinessModelData } from "@/lib/v3-data";

export function BusinessModelLesson({ data }: { data: BusinessModelData }) {
  const { profile } = data.selected;
  const { company } = profile;
  const plan = plans.businessModel(data);
  const key = `${company.ticker}:${profile.filing.accession}`;
  return (
    <LessonPage
      id="business-model"
      companySlug={company.slug}
      player={
        <PaperLesson
          {...playerProps("business-model", company)}
          plan={plan}
          switcher={<CompanySwitch companies={data.companies} selected={company} href={getLesson("business-model").href} />}
        />
      }
    >
      <KeepInMind
        notes={[
          "This lesson shows how money arrives, not how much each path brings in.",
          "A product you know well isn’t proof that the business is doing well.",
          "These descriptions restate the company’s own annual filing in plain words.",
        ]}
        lookAt={[
          "Which payments happen once (a purchase) and which repeat (a subscription or a fee).",
          "Whether most paths depend on one product or one kind of customer.",
          "How much each path brings in (next lesson).",
        ]}
      />
      <Block title="Where the numbers come from">
        <Receipt
          title={`What ${company.name} says in its filing`}
          rows={[
            data.revenue.state === "available"
              ? { ev: "reported", label: `Revenue, FY${data.revenue.fact.fiscalYear}`, value: formatExactUsd(data.revenue.fact.value) }
              : { ev: "none", label: "Revenue", value: "Not available yet" },
            ...profile.evidence.map((item) => ({ label: <><b>{item.topic}.</b> {item.paraphrasedFinding}</>, value: item.section, words: true })),
          ]}
        >
          <Fine>
            {company.name} · Form {profile.filing.form} for FY{profile.filing.fiscalYear}, filed {formatDate(profile.filing.filedAt)} ·{" "}
            {profile.filing.primarySection} · <SourceLink href={profile.filing.sourceUrl}>SEC filing</SourceLink>
          </Fine>
        </Receipt>
        <h3>Three companies, three different ways to get paid</h3>
        {data.all.map(({ profile: other, trace }) => (
          <Fragment key={other.company.ticker}>
            <p><b>{other.company.name}.</b> {howItGetsPaid(other)}</p>
            <Minor summary={`Who pays, and how (${trace.paths.length})`}>
              {plainPaths(other, trace).map((path) => (
                <li key={path.id}><b>{path.payer}</b>: {path.gets.charAt(0).toLowerCase() + path.gets.slice(1)}. {path.pays}.</li>
              ))}
            </Minor>
          </Fragment>
        ))}
        <PaperKey note="Business descriptions from each company’s 10-K, put in plain words by FinPath. Revenue from SEC company facts." />
      </Block>
      <Folds>
        <Practice title="How the filing groups the business, and a quick check">
          <BusinessModelLearning key={key} profile={profile} part="practice" />
        </Practice>
        <MoreDetail><BusinessModelLearning key={`detail:${key}`} profile={profile} part="detail" /></MoreDetail>
        {plan ? <StepsAsText plan={plan} /> : null}
      </Folds>
    </LessonPage>
  );
}
