// Explore: one reviewed company's records as dense, sourced tables. Each block
// shows only what that company is reviewed for; anything else says so plainly
// (○), never 0. Sections collapse on phones (Panel).
import Link from "next/link";
import type { ReactNode } from "react";

import type { IncomeStatementLineId, SupportedCompany } from "@/lib/api";
import { nonCurrentSecuritiesBasis } from "@/lib/balance-sheet-learning";
import type { DerivedEvidence, ReportedEvidence } from "@/lib/evidence";
import { formatRevenueGrowthRate } from "@/lib/history-insight";
import type { ExploreData, Missing } from "@/lib/v3-explore";
import type { LatestRevenue, Unavailable as UnavailableState } from "@/lib/v3-data";

import { NewerFilingNote, PaperKey, SourceLink } from "@/components/paper/below";
import { PageTransition } from "@/components/paper/page-transition";
import paper from "@/components/paper/paper.module.css";
import { FlatYear } from "@/components/home/flat-year";
import { capabilityLabels, formatBillions, formatDate, formatExactCount, formatExactUsd, formatPerHundred, roundedSumNote } from "@/components/v3/format";
import { deskRows } from "@/lib/lesson-scenes/desk-words";
import { reportedSource, shortName, sourceBook, yearSpan } from "@/lib/lesson-scenes/write";
import { scaleFor, type Scene, type SceneItem } from "@/lib/paper-scene";

import styles from "./company.module.css";
import { Panel } from "./panel";

const capabilityKeys = Object.keys(capabilityLabels) as (keyof typeof capabilityLabels)[];

/** Plain names for the reviewed income statement lines, the same for every company. */
const incomeLabels: Record<IncomeStatementLineId, string> = {
  "total-net-sales": "Revenue",
  "total-cost-of-sales": "Cost of sales",
  "gross-margin": "Gross margin",
  "total-operating-expenses": "Operating expenses",
  "operating-income": "Operating income",
  "other-income-expense-net": "Other income / (expense), net",
  "income-before-income-taxes": "Income before taxes",
  "income-tax-provision": "Income taxes",
  "net-income": "Net income",
};

function Mark({ kind }: { kind: "reported" | "calculated" }) {
  return kind === "reported" ? (
    <span className={styles.mark} title="Reported by the company">
      ■<span className="sr-only"> reported</span>
    </span>
  ) : (
    <span className={styles.mark} data-ev="calculated" title="Calculated by FinPath">
      ▲<span className="sr-only"> calculated</span>
    </span>
  );
}

function AmountHead() {
  return (
    <thead>
      <tr>
        <th scope="col">Line</th>
        <th scope="col" className={styles.n}>Exact USD</th>
        <th scope="col" className={styles.n}>Billions</th>
        <th scope="col">Source</th>
      </tr>
    </thead>
  );
}

function AmountRow({
  kind,
  label,
  value,
  source,
  subtotal,
  note,
}: {
  kind: "reported" | "calculated";
  label: string;
  value: number;
  source: ReactNode;
  subtotal?: boolean;
  note?: string;
}) {
  return (
    <tr className={subtotal ? styles.subtotal : undefined}>
      <td>
        <Mark kind={kind} /> {label} {note ? <span className={styles.fine}>· {note}</span> : null}
      </td>
      <td className={styles.n} data-ev={kind}>{formatExactUsd(value)}</td>
      <td className={styles.n} data-ev={kind}>{formatBillions(value)}</td>
      <td>{source}</td>
    </tr>
  );
}

const reportedRow = (label: string, evidence: ReportedEvidence, subtotal?: boolean) => (
  <AmountRow kind="reported" label={label} value={evidence.reportedFact.value} subtotal={subtotal} source={<SourceLink href={evidence.filing.sourceUrl}>10-K</SourceLink>} />
);

const derivedRow = (label: string, evidence: DerivedEvidence) => (
  <AmountRow kind="calculated" label={label} value={evidence.calculation.exactResult} note={evidence.calculation.formula} source={<span className={styles.fine}>FinPath</span>} />
);

function NotReviewed({ state }: { state: Missing | UnavailableState }) {
  return (
    <p className={styles.missing} role="status" data-unavailable="">
      ○ {state.message} {state.state === "unavailable" ? "FinPath won’t show a guessed number." : ""}
    </p>
  );
}

/** Lessons that can open with this company, by its own capabilities. */
function learnLinks(company: SupportedCompany): Array<[string, string]> {
  const can = company.capabilities;
  const q = `?company=${company.slug}`;
  const apple = company.ticker === "AAPL";
  const links: Array<[string, string, boolean]> = [
    ["How it gets paid", `/learn/company-analysis/business-model${q}`, true],
    ["Revenue", `/learn/company-analysis/revenue${q}`, can.revenue],
    ["Revenue growth", `/learn/company-analysis/revenue-growth${q}`, can.revenueGrowth],
    ["Net income and margin", "/learn/company-analysis/profit", apple && can.incomeStatement],
    ["Cash flow", `/learn/company-analysis/operating-cash-flow${q}`, can.cashFlow],
    ["What it owns and owes", `/learn/company-analysis/balance-sheet${q}`, can.balanceSheet],
    ["Cash and borrowings", `/learn/company-analysis/cash-and-debt${q}`, can.cashDebt],
    ["How the statements connect", "/learn/company-analysis/three-statements-connect", apple && can.threeStatements],
    ["Earnings per share", `/learn/company-analysis/eps-and-share-count${q}`, can.earningsPerShare && can.sharesOutstanding],
    ["Market cap at your price", `/learn/company-analysis/market-cap${q}`, can.sharesOutstanding],
    ["P/E at your price", `/learn/company-analysis/pe-ratio${q}`, can.earningsPerShare],
    ["Your checkup", "/learn/company-analysis/capstone", apple],
  ];
  return links.filter(([, , ok]) => ok).map(([label, href]) => [label, href]);
}

/** This company's year as one strip, with what was left laid under its start. */
function yearOnDesk({ company, revenue, income }: ExploreData): { scene: Scene; sources: ReturnType<typeof sourceBook>["sources"] } | null {
  if (revenue.state !== "available") return null;
  const latest = revenue.series.at(-1);
  if (!latest || !(latest.value > 0)) return null;
  const name = shortName(company.name);
  const book = sourceBook();
  const items: SceneItem[] = [
    {
      kind: "strip", id: "sales", row: 0, from: 0, amount: latest.value, ev: "reported", tear: "both",
      name: `Customers paid ${name}, FY${latest.fiscalYear}`, value: formatBillions(latest.value),
      source: book.add("sales", reportedSource(company.name, `Revenue, ${yearSpan(latest)}`, latest)),
    },
  ];
  const year = income.state === "available" ? income.statement.statement : null;
  if (income.state === "missing") items.push({ kind: "unchecked", id: "left", row: 1, name: "What was left", reason: "income statement not checked yet" });
  else if (income.state === "available" && year?.fiscalYear === latest.fiscalYear && income.lines["net-income"] > 0) {
    items.push({
      kind: "strip", id: "left", row: 1, from: 0, amount: income.lines["net-income"], ev: "reported", tear: "right", marked: true,
      name: "What was left", value: formatBillions(income.lines["net-income"]),
      source: book.add("left", reportedSource(company.name, `Net income, ${yearSpan(year)}`, year)),
    });
  }
  return { scene: { unit: "billions", ...scaleFor(latest.value), rows: 2, items }, sources: book.sources };
}

export function CompanyPage({ data }: { data: ExploreData }) {
  const { company, companies, revenue, income, cash, position, eps, shares } = data;
  const name = shortName(company.name);
  const desk = yearOnDesk(data);
  const growthByYear = new Map(
    revenue.state === "available"
      ? revenue.growth.flatMap((row) => (row.state === "available" ? [[row.fiscalYear, row] as const] : []))
      : [],
  );
  const latest = revenue.state === "available" ? revenue.series.at(-1) : undefined;
  const reconciled = income.state === "available" ? income : null;
  const chain = cash.state === "available" ? cash.data : null;
  const pos = position.state === "available" ? position : null;
  const epsResponse = eps.state === "available" ? eps.response : null;
  const sharesResponse = shares.state === "available" ? shares.response : null;
  const basis = nonCurrentSecuritiesBasis(company.ticker);

  const facts: Array<{ name: string; value: string; ev: "reported" | "calculated" }> = [
    ...(latest ? [{ name: `Revenue, FY${latest.fiscalYear}`, value: formatBillions(latest.value), ev: "reported" as const }] : []),
    ...(reconciled
      ? [
          { name: "Net income", value: formatBillions(reconciled.lines["net-income"]), ev: "reported" as const },
          { name: "Kept per $100 of sales", value: formatPerHundred(reconciled.derivation.displayPercent), ev: "calculated" as const },
        ]
      : []),
    ...(chain
      ? [
          { name: "Operating cash flow", value: formatBillions(chain.cash.operatingCashFlow.reportedFact.value), ev: "reported" as const },
          { name: "Free cash flow", value: formatBillions(chain.cash.freeCashFlow.calculation.exactResult), ev: "calculated" as const },
        ]
      : []),
    ...(epsResponse ? [{ name: "Diluted EPS", value: `$${epsResponse.statement.dilutedEps.value}`, ev: "reported" as const }] : []),
  ];

  return (
    <PageTransition>
      <div>
      <section className={`${paper.desk} ${styles.band}`} data-desk="" data-topdesk="" data-part={6} aria-label={`${company.name}, one year`}>
        <div className={paper.mat} data-mat="" />
        <div>
          <nav aria-label="Breadcrumb"><Link href="/explore">Explore</Link></nav>
          <h1>{company.name}</h1>
          <p>{company.ticker}, CIK {company.cik}, checked through FY{company.reviewedFiscalYear}</p>
          <nav className={styles.switcher} aria-label="Choose a company">
            {companies.map((item) => (
              <Link key={item.ticker} href={`/company/${item.slug}`} aria-current={item.ticker === company.ticker ? "page" : undefined}><span>{shortName(item.name)}</span></Link>
            ))}
          </nav>
        </div>
        {desk ? (
          <>
            <div className={styles.year}><FlatYear scene={desk.scene} sources={desk.sources} /></div>
            <ul className="sr-only" aria-label="On the desk">{deskRows(desk.scene).map((row) => <li key={row}>{row}</li>)}</ul>
          </>
        ) : null}
      </section>

      <div className={styles.page}>
        <ul className={styles.coverage} aria-label="Records checked">
          {capabilityKeys.map((key) => (
            <li key={key} data-missing={company.capabilities[key] ? undefined : ""}>
              {company.capabilities[key] ? "✓" : "○"} {capabilityLabels[key]}
            </li>
          ))}
        </ul>
        {facts.length > 0 ? (
          <dl className={styles.facts}>
            {facts.map((fact) => (
              <div key={fact.name}>
                <dt><Mark kind={fact.ev} /> {fact.name}</dt>
                <dd data-ev={fact.ev}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      <div className={styles.grid}>
        <Panel id="ex-rev" title="Revenue by year" wide meta={`Every 10-K FinPath has for ${name}`}>
          {revenue.state === "available" ? (
            <div className={styles.scroll}>
              <NewerFilingNote
                companyName={company.name}
                newerFiling={revenue.newerFiling}
                fiscalYear={revenue.series.at(-1)?.fiscalYear ?? company.reviewedFiscalYear}
              />
              <table>
                <thead>
                  <tr>
                    <th scope="col">Year</th>
                    <th scope="col" className={styles.n}>Revenue (exact USD)</th>
                    <th scope="col" className={styles.n}>Billions</th>
                    <th scope="col" className={styles.n}>vs prior year</th>
                    <th scope="col">Period</th>
                    <th scope="col">Filed</th>
                    <th scope="col">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {[...revenue.series].reverse().map((fact) => {
                    const growth = growthByYear.get(fact.fiscalYear);
                    return (
                      <tr key={fact.accession + fact.fiscalYear}>
                        <td>
                          <Mark kind="reported" /> FY{fact.fiscalYear}
                        </td>
                        <td className={styles.n}>{formatExactUsd(fact.value)}</td>
                        <td className={styles.n}>{formatBillions(fact.value)}</td>
                        <td className={styles.n} data-ev={growth ? "calculated" : undefined}>
                          {growth ? formatRevenueGrowthRate(growth.percentageChange) : <span className={styles.fine}>○ no earlier year</span>}
                        </td>
                        <td className={styles.number}>
                          {fact.startDate} → {fact.endDate}
                        </td>
                        <td className={styles.number}>{fact.filedAt}</td>
                        <td>
                          <SourceLink href={fact.sourceUrl}>{fact.form}</SourceLink>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <details className={styles.filings}>
                <summary>More detail</summary>
                <div>
                  <p className={styles.fine}>Each year’s number comes from this filing. The accession number finds it on SEC EDGAR.</p>
                  <ul>
                    {[...revenue.series].reverse().map((fact) => (
                      <li key={`${fact.accession}-${fact.fiscalYear}`}>
                        <span className={styles.number}>FY{fact.fiscalYear}</span> · Form {fact.form} filed {formatDate(fact.filedAt)} · accession{" "}
                        <span className={styles.number}>{fact.accession}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </div>
          ) : (
            <NotReviewed state={revenue} />
          )}
        </Panel>

        <Panel
          id="ex-is"
          title="Income statement"
          meta={reconciled ? `FY${reconciled.statement.statement.fiscalYear} · ${reconciled.statement.statement.startDate} → ${reconciled.statement.statement.endDate}` : "○ not reviewed"}
        >
          {reconciled ? (
            <div className={styles.scroll}>
              <table>
                <AmountHead />
                <tbody>
                  {reconciled.statement.statement.lines.map((line) => (
                    <AmountRow
                      key={line.id}
                      kind="reported"
                      label={incomeLabels[line.id]}
                      value={line.value}
                      subtotal={line.role === "subtotal" || line.role === "final-total"}
                      source={<SourceLink href={reconciled.statement.statement.sourceUrl}>10-K</SourceLink>}
                    />
                  ))}
                  <tr>
                    <td>
                      <Mark kind="calculated" /> Kept per $100 of sales <span className={styles.fine}>· net income ÷ revenue</span>
                    </td>
                    <td className={styles.n} data-ev="calculated">${reconciled.derivation.displayPercent.toFixed(1)}</td>
                    <td className={styles.n} data-ev="calculated" />
                    <td className={styles.fine}>FinPath</td>
                  </tr>
                </tbody>
              </table>
              <p className={styles.fine} data-rounding-note="">{roundedSumNote}</p>
            </div>
          ) : income.state !== "available" ? (
            <NotReviewed state={income} />
          ) : null}
        </Panel>

        <Panel id="ex-cf" title="Cash flow" meta={chain ? `FY${chain.filing.fiscalYear} · ${chain.filing.startDate} → ${chain.filing.endDate}` : "○ not reviewed"}>
          {chain ? (
            <div className={styles.scroll}>
              <table>
                <AmountHead />
                <tbody>
                  {reportedRow("Cash at the start of the year", chain.cash.activityEvidence.beginningBalance)}
                  {reportedRow("Operating activities", chain.cash.activityEvidence.operating)}
                  {reportedRow("Investing activities", chain.cash.activityEvidence.investing)}
                  {reportedRow("Financing activities", chain.cash.activityEvidence.financing)}
                  {chain.exchangeRateEffect ? reportedRow("Effect of exchange rates", chain.exchangeRateEffect) : null}
                  {reportedRow("Change in cash", chain.cash.activityEvidence.reportedChange, true)}
                  {reportedRow("Cash at the end of the year", chain.cash.activityEvidence.endingBalance, true)}
                  {derivedRow("Free cash flow", chain.cash.freeCashFlow)}
                </tbody>
              </table>
              <p className={styles.fine} data-rounding-note="">{roundedSumNote}</p>
            </div>
          ) : cash.state !== "available" ? (
            <NotReviewed state={cash} />
          ) : null}
        </Panel>

        <Panel id="ex-bs" title="What it owns and owes" meta={pos ? `On ${formatDate(pos.balanceSheet.statement.asOfDate)}` : "○ not reviewed"}>
          {pos ? (
            <div className={styles.scroll}>
              <table>
                <AmountHead />
                <tbody>
                  <AmountRow kind="reported" label="Total assets" value={pos.balanceSheet.statement.assets.value} subtotal source={<SourceLink href={pos.balanceSheet.statement.sourceUrl}>10-K</SourceLink>} />
                  <AmountRow
                    kind={pos.balanceSheet.statement.liabilities.evidenceKind === "reported" ? "reported" : "calculated"}
                    label="Total liabilities"
                    note={pos.balanceSheet.statement.liabilities.evidenceKind === "reported" ? undefined : "sum of the reported liability lines"}
                    value={pos.balanceSheet.statement.liabilities.value}
                    source={<SourceLink href={pos.balanceSheet.statement.sourceUrl}>10-K</SourceLink>}
                  />
                  <AmountRow kind="reported" label="Shareholders’ equity" value={pos.balanceSheet.statement.equity.value} source={<SourceLink href={pos.balanceSheet.statement.sourceUrl}>10-K</SourceLink>} />
                  <AmountRow kind="reported" label="Cash and cash equivalents" value={pos.cashDebt.cashPosition.amount} source={<SourceLink href={pos.balanceSheet.statement.sourceUrl}>10-K</SourceLink>} />
                  {pos.cashDebt.securityPositions.map((item) => (
                    <AmountRow
                      key={item.id}
                      kind="reported"
                      label={item.label}
                      note={item.horizon === "non-current" ? (basis ? "matures in more than a year" : "non-current") : "current"}
                      value={item.amount}
                      source={<SourceLink href={pos.balanceSheet.statement.sourceUrl}>10-K</SourceLink>}
                    />
                  ))}
                  {pos.cashDebt.cashAndSecuritiesPosition ? (
                    <AmountRow kind="calculated" label="Cash + securities" note="sum of the lines above" value={pos.cashDebt.cashAndSecuritiesPosition.amount} subtotal source={<span className={styles.fine}>FinPath</span>} />
                  ) : null}
                  <AmountRow
                    kind="calculated"
                    label="Borrowings"
                    note={pos.balanceSheet.statement.simpleBorrowings.formula}
                    value={pos.cashDebt.borrowingPosition.amount}
                    source={<span className={styles.fine}>FinPath</span>}
                  />
                </tbody>
              </table>
              <p className={styles.fine} data-rounding-note="">{roundedSumNote}</p>
              {pos.cashDebt.cashAndSecuritiesStatus === "no-reviewed-securities" ? (
                <p className={styles.fine}>○ This balance sheet has no marketable securities line, so only cash is counted.</p>
              ) : null}
            </div>
          ) : position.state !== "available" ? (
            <NotReviewed state={position} />
          ) : null}
        </Panel>

        <Panel id="ex-ps" title="Per share" meta="No market prices are shown">
          <table>
            <thead>
              <tr>
                <th scope="col">Line</th>
                <th scope="col" className={styles.n}>Value</th>
                <th scope="col">Period or date</th>
                <th scope="col">Source</th>
              </tr>
            </thead>
            <tbody>
              {epsResponse ? (
                <>
                  <tr>
                    <td><Mark kind="reported" /> Diluted EPS</td>
                    <td className={styles.n}>${epsResponse.statement.dilutedEps.value}</td>
                    <td className={styles.number}>FY{epsResponse.statement.fiscalYear}</td>
                    <td><SourceLink href={epsResponse.statement.sourceUrl}>10-K</SourceLink></td>
                  </tr>
                  <tr>
                    <td><Mark kind="reported" /> Basic EPS</td>
                    <td className={styles.n}>${epsResponse.statement.basicEps.value}</td>
                    <td className={styles.number}>FY{epsResponse.statement.fiscalYear}</td>
                    <td><SourceLink href={epsResponse.statement.sourceUrl}>10-K</SourceLink></td>
                  </tr>
                </>
              ) : (
                <tr>
                  <td>○ EPS</td>
                  <td colSpan={3} className={styles.fine}>{eps.state === "available" ? "" : eps.message}</td>
                </tr>
              )}
              {sharesResponse ? (
                <tr>
                  <td><Mark kind="reported" /> Shares outstanding</td>
                  <td className={styles.n}>{formatExactCount(sharesResponse.fact.value)}</td>
                  <td className={styles.number}>{sharesResponse.fact.asOfDate}</td>
                  <td><SourceLink href={sharesResponse.fact.sourceUrl}>10-K cover</SourceLink></td>
                </tr>
              ) : (
                <tr>
                  <td>○ Shares outstanding</td>
                  <td colSpan={3} className={styles.fine}>{shares.state === "available" ? "" : shares.message}</td>
                </tr>
              )}
              <tr>
                <td>○ Share price</td>
                <td className={styles.n}><span className={styles.fine}>not shown</span></td>
                <td colSpan={2} className={styles.fine}>FinPath has no approved price data</td>
              </tr>
            </tbody>
          </table>
        </Panel>

        <Panel id="ex-learn" title={`Learn with ${name}`} meta="Lessons that can use this company’s records">
          <ul className={styles.learnLinks}>
            {learnLinks(company).map(([label, href]) => (
              <li key={href}>
                <Link href={href}>{label}</Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel id="ex-cov" title="What FinPath has checked, by company" wide meta="○ = not available yet, never zero">
          <div className={styles.scroll}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Company</th>
                  <th scope="col">Year</th>
                  {capabilityKeys.map((key) => (
                    <th key={key} scope="col">{capabilityLabels[key]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {companies.map((item) => (
                  <tr key={item.ticker} data-selected={item.ticker === company.ticker ? "" : undefined}>
                    <th scope="row">
                      <Link href={`/company/${item.slug}`}>{item.ticker}</Link>
                    </th>
                    <td className={styles.number}>FY{item.reviewedFiscalYear}</td>
                    {capabilityKeys.map((key) => (
                      <td key={key}>{item.capabilities[key] ? "✓" : <span className={styles.fine}>○</span>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className={styles.key}>
        <PaperKey note={`${company.name}’s annual 10-K filings via SEC company facts. Exact USD values are shown next to the rounded ones.`} />
      </div>
      </div>
    </PageTransition>
  );
}

/* ---------------- /explore · the company index ---------------- */

export function CompanyDirectory({ companies, revenue }: { companies: SupportedCompany[]; revenue: LatestRevenue[] }) {
  return (
    <PageTransition>
      <div>
        <header className={styles.head}>
          <h1>Pick a company and read its records.</h1>
          <p>
            Every number comes from the company’s own annual filing with the SEC, with a link to the source. This is a list of what
            FinPath has checked, not a ranking.
          </p>
        </header>
        <ul className={styles.directory}>
          {companies.map((company) => {
            const record = revenue.find((item) => item.company.ticker === company.ticker);
            return (
              <li key={company.ticker}>
                <div>
                  <h2><Link href={`/company/${company.slug}`}>{company.name}</Link></h2>
                  <p className={styles.fine}>{company.ticker}, checked through FY{company.reviewedFiscalYear}</p>
                </div>
                <dl className={styles.facts}>
                  {record?.state === "available" ? (
                    <div>
                      <dt><Mark kind="reported" /> Revenue, FY{record.latest.fiscalYear}</dt>
                      <dd>{formatBillions(record.latest.value)}</dd>
                    </div>
                  ) : (
                    <div>
                      <dt>○ Revenue</dt>
                      <dd data-words="">Not available yet</dd>
                    </div>
                  )}
                </dl>
                <ul className={styles.coverage} aria-label="Records checked">
                  {capabilityKeys.map((key) => (
                    <li key={key} data-missing={company.capabilities[key] ? undefined : ""}>
                      {company.capabilities[key] ? "✓" : "○"} {capabilityLabels[key]}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
        <div className={styles.key}>
          <PaperKey note="○ means FinPath hasn’t checked that record for this company yet. It is never shown as zero." />
        </div>
      </div>
    </PageTransition>
  );
}

export function ResearchUnavailable({ children }: { children: ReactNode }) {
  return (
    <PageTransition>
      <header className={styles.head}>
        <p><Link href="/explore">Explore</Link></p>
        <h1>Company research is temporarily unavailable.</h1>
        <p role="status" data-unavailable="">{children}</p>
      </header>
    </PageTransition>
  );
}
