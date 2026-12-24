"use client";

/* Home hero (V3.1 §5.1): where Apple's revenue goes, as a flow chart drawn
   from the nine reviewed income-statement lines. Every value is passed in
   from the reviewed statement; nothing here is a fallback. Two steps: revenue
   splits into cost of sales and gross margin, then flows on to net income. */

import type { ReactNode } from "react";

import { formatBillions, roundedSumNote } from "./format";
import { Reveal, StepStory, useStage, type Stage } from "./motion";
import styles from "./hero-flow.module.css";

export type FlowLines = {
  revenue: number;
  costOfSales: number;
  grossMargin: number;
  operatingExpenses: number;
  operatingIncome: number;
  otherIncomeExpense: number;
  incomeBeforeTaxes: number;
  incomeTax: number;
  netIncome: number;
};

/* All visible copy for the chart, in one place for a later translation. */
const copy = {
  label: (company: string, year: number) => `Where ${company}’s FY${year} revenue goes, from its income statement`,
  names: {
    revenue: "Revenue",
    costOfSales: "Cost of sales",
    grossMargin: "Gross margin",
    operatingExpenses: "Operating expenses",
    operatingIncome: "Operating income",
    otherIncomeExpense: "Other income/(expense), net",
    incomeBeforeTaxes: "Income before taxes",
    incomeTax: "Income tax",
    netIncome: "Net income",
  } satisfies Record<keyof FlowLines, string>,
  notDrawn:
    "The flow chart only draws a year where every subtotal is positive. The lines are listed in the receipt instead.",
};

/** The chart is drawn only for a profitable year with the usual signs; otherwise the words carry it. */
export function canDrawFlow(lines: FlowLines): boolean {
  return (
    lines.revenue > 0 &&
    lines.costOfSales >= 0 &&
    lines.grossMargin > 0 &&
    lines.operatingExpenses >= 0 &&
    lines.operatingIncome > 0 &&
    lines.incomeBeforeTaxes > 0 &&
    lines.incomeTax >= 0 &&
    lines.netIncome > 0
  );
}

/* ---------- geometry (viewBox 1000 × 560) ---------- */

const W = 1000;
const H = 560;
const TOP = 36;
const NODE = 14;
const GAP = 26;
const COLS = [0, 200, 400, 600, 800];
/* Room under a column's top label before the next bar in that column starts,
   so a wrapped label (up to four short lines on a phone) never overlaps it. */
const LABEL_ROOM = 150;
const below = (node: { y: number; h: number }) => node.y + Math.max(node.h + GAP, LABEL_ROOM);

type Node = { key: keyof FlowLines; x: number; y: number; h: number; value: number; step: number; out?: boolean };
type Link = { from: Node; to: Node; fy: number; ty: number; h: number; step: number; out?: boolean; order: number; up?: boolean };

function layout(lines: FlowLines) {
  const u = 400 / lines.revenue;
  const hh = (value: number) => Math.max(Math.abs(value) * u, 1.5);

  const revenue: Node = { key: "revenue", x: COLS[0], y: TOP, h: hh(lines.revenue), value: lines.revenue, step: 1 };
  const gross: Node = { key: "grossMargin", x: COLS[1], y: TOP, h: hh(lines.grossMargin), value: lines.grossMargin, step: 1 };
  const cost: Node = { key: "costOfSales", x: COLS[1], y: below(gross), h: hh(lines.costOfSales), value: lines.costOfSales, step: 1, out: true };
  const operating: Node = { key: "operatingIncome", x: COLS[2], y: TOP, h: hh(lines.operatingIncome), value: lines.operatingIncome, step: 2 };
  const opex: Node = { key: "operatingExpenses", x: COLS[2], y: below(operating), h: hh(lines.operatingExpenses), value: lines.operatingExpenses, step: 2, out: true };
  const pretax: Node = { key: "incomeBeforeTaxes", x: COLS[3], y: TOP, h: hh(lines.incomeBeforeTaxes), value: lines.incomeBeforeTaxes, step: 2 };
  const otherOut = lines.otherIncomeExpense < 0;
  const other: Node = otherOut
    ? { key: "otherIncomeExpense", x: COLS[3], y: below(pretax), h: hh(lines.otherIncomeExpense), value: lines.otherIncomeExpense, step: 2, out: true }
    : // Added in just under the bar it feeds, clear of the operating expenses label.
      { key: "otherIncomeExpense", x: COLS[3], y: below(pretax) + 30, h: hh(lines.otherIncomeExpense), value: lines.otherIncomeExpense, step: 2 };
  const net: Node = { key: "netIncome", x: COLS[4], y: TOP, h: hh(lines.netIncome), value: lines.netIncome, step: 2 };
  const tax: Node = { key: "incomeTax", x: COLS[4], y: below(net), h: hh(lines.incomeTax), value: lines.incomeTax, step: 2, out: true };

  const links: Link[] = [
    { from: revenue, to: gross, fy: revenue.y, ty: gross.y, h: gross.h, step: 1, order: 0 },
    { from: revenue, to: cost, fy: revenue.y + gross.h, ty: cost.y, h: cost.h, step: 1, out: true, order: 0 },
    { from: gross, to: operating, fy: gross.y, ty: operating.y, h: operating.h, step: 2, order: 0 },
    { from: gross, to: opex, fy: gross.y + operating.h, ty: opex.y, h: opex.h, step: 2, out: true, order: 0 },
  ];
  if (otherOut) {
    links.push(
      { from: operating, to: pretax, fy: operating.y, ty: pretax.y, h: pretax.h, step: 2, order: 1 },
      { from: operating, to: other, fy: operating.y + pretax.h, ty: other.y, h: other.h, step: 2, out: true, order: 1 },
    );
  } else {
    links.push(
      { from: operating, to: pretax, fy: operating.y, ty: pretax.y, h: operating.h, step: 2, order: 1 },
      { from: other, to: pretax, fy: other.y, ty: pretax.y + pretax.h, h: other.h, step: 2, order: 1, up: true },
    );
  }
  links.push(
    { from: pretax, to: net, fy: pretax.y, ty: net.y, h: net.h, step: 2, order: 2 },
    { from: pretax, to: tax, fy: pretax.y + net.h, ty: tax.y, h: tax.h, step: 2, out: true, order: 2 },
  );

  const nodes = [revenue, gross, cost, operating, opex, other, pretax, net, tax];
  const order = (node: Node) => COLS.indexOf(node.x);
  return { nodes, links, order };
}

function band(link: Link) {
  // Straight up into the bar above, as thick as its amount like every other band.
  if (link.up) return `M${link.from.x + (NODE - link.h) / 2},${link.fy} V${link.ty} h${link.h} V${link.fy} Z`;
  const x1 = link.from.x + NODE;
  const x2 = link.to.x;
  const xm = (x1 + x2) / 2;
  const { fy, ty, h } = link;
  return `M${x1},${fy} C${xm},${fy} ${xm},${ty} ${x2},${ty} L${x2},${ty + h} C${xm},${ty + h} ${xm},${fy + h} ${x1},${fy + h} Z`;
}

function FlowFigure({ lines, stage, label }: { lines: FlowLines; stage: Stage; label: string }) {
  const { nodes, links, order } = layout(lines);
  return (
    <div className={styles.figure}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} aria-hidden="true" focusable="false">
        {links.map((link, index) => (
          <Reveal key={index} stage={stage} at={link.step} as="g" variant="grow-x" className={styles[`delay${link.step === 1 ? 0 : link.order}`]}>
            <path d={band(link)} className={link.out ? styles.linkOut : styles.link} />
          </Reveal>
        ))}
        {nodes.map((node) => (
          <Reveal key={node.key} stage={stage} at={node.step} as="g" variant="fade" className={styles[`delay${node.step === 1 ? 0 : Math.max(0, order(node) - 2)}`]}>
            <rect x={node.x} y={node.y} width={NODE} height={node.h} className={node.out ? styles.nodeOut : styles.node} />
          </Reveal>
        ))}
      </svg>
      {/* Labels are HTML, positioned over the chart, so they can wrap and be translated. */}
      {nodes.map((node) => {
        return (
          <Reveal
            key={node.key}
            stage={stage}
            at={node.step}
            variant="fade"
            className={`${styles.label} ${styles[`delay${node.step === 1 ? 0 : Math.max(0, order(node) - 2)}`]}`}
          >
            <span
              className={styles.labelInner}
              style={{
                top: `${(node.y / H) * 100}%`,
                left: `${((node.x + NODE + 4) / W) * 100}%`,
              }}
            >
              {/* A break point after "/" lets long names wrap inside their column on phones. */}
              <span>{copy.names[node.key].replaceAll("/", "/​")}</span>
              <b>{formatBillions(node.value)}</b>
            </span>
          </Reveal>
        );
      })}
      <span className={styles.legend}>
        <span aria-hidden="true">■</span> {label}
        <small data-rounding-note="">{roundedSumNote}</small>
      </span>
    </div>
  );
}

/* ---------- phone: one step at a time, two or three columns ----------
   A phone is too narrow for five columns at a readable size (labels were
   about 10px). Each step draws only its own columns, at its own scale, with
   labels of at least 13px:
     1. Revenue → gross margin, cost of sales
     2. Gross margin → operating income, operating expenses
     3. Operating income → income before taxes (± other) → net income, tax */

type PNode = { key: keyof FlowLines; value: number; out?: boolean };
type PLink = { from: keyof FlowLines; to: keyof FlowLines; value: number; out?: boolean };
type Panel = { columns: PNode[][]; links: PLink[] };

function phonePanels(lines: FlowLines): Panel[] {
  const otherOut = lines.otherIncomeExpense < 0;
  const other = Math.abs(lines.otherIncomeExpense);
  return [
    {
      columns: [
        [{ key: "revenue", value: lines.revenue }],
        [{ key: "grossMargin", value: lines.grossMargin }, { key: "costOfSales", value: lines.costOfSales, out: true }],
      ],
      links: [
        { from: "revenue", to: "grossMargin", value: lines.grossMargin },
        { from: "revenue", to: "costOfSales", value: lines.costOfSales, out: true },
      ],
    },
    {
      columns: [
        [{ key: "grossMargin", value: lines.grossMargin }],
        [{ key: "operatingIncome", value: lines.operatingIncome }, { key: "operatingExpenses", value: lines.operatingExpenses, out: true }],
      ],
      links: [
        { from: "grossMargin", to: "operatingIncome", value: lines.operatingIncome },
        { from: "grossMargin", to: "operatingExpenses", value: lines.operatingExpenses, out: true },
      ],
    },
    otherOut
      ? {
          columns: [
            [{ key: "operatingIncome", value: lines.operatingIncome }],
            [{ key: "incomeBeforeTaxes", value: lines.incomeBeforeTaxes }, { key: "otherIncomeExpense", value: lines.otherIncomeExpense, out: true }],
            [{ key: "netIncome", value: lines.netIncome }, { key: "incomeTax", value: lines.incomeTax, out: true }],
          ],
          links: [
            { from: "operatingIncome", to: "incomeBeforeTaxes", value: lines.incomeBeforeTaxes },
            { from: "operatingIncome", to: "otherIncomeExpense", value: other, out: true },
            { from: "incomeBeforeTaxes", to: "netIncome", value: lines.netIncome },
            { from: "incomeBeforeTaxes", to: "incomeTax", value: lines.incomeTax, out: true },
          ],
        }
      : {
          columns: [
            [{ key: "operatingIncome", value: lines.operatingIncome }, { key: "otherIncomeExpense", value: lines.otherIncomeExpense }],
            [{ key: "incomeBeforeTaxes", value: lines.incomeBeforeTaxes }],
            [{ key: "netIncome", value: lines.netIncome }, { key: "incomeTax", value: lines.incomeTax, out: true }],
          ],
          links: [
            { from: "operatingIncome", to: "incomeBeforeTaxes", value: lines.operatingIncome },
            { from: "otherIncomeExpense", to: "incomeBeforeTaxes", value: other },
            { from: "incomeBeforeTaxes", to: "netIncome", value: lines.netIncome },
            { from: "incomeBeforeTaxes", to: "incomeTax", value: lines.incomeTax, out: true },
          ],
        },
  ];
}

/* Phone geometry in a 100 × 100 box stretched to the panel (bars and bands only;
   labels are HTML so they keep their real size). */
const P_BAR = 3;
const P_SPAN = 58; // height of the tallest column's flow
const P_GAP = 6;
const P_LABEL_ROOM = 24; // two-line name + value at 13px in an 18rem panel

function placePanel(panel: Panel) {
  const xs = panel.columns.length === 2 ? [0, 52] : [0, 35, 70];
  const u = P_SPAN / Math.max(...panel.columns.map((column) => column.reduce((sum, node) => sum + Math.abs(node.value), 0)));
  const hh = (value: number) => Math.max(Math.abs(value) * u, 0.8);
  const placed = new Map<keyof FlowLines, { node: PNode; x: number; y: number; h: number; col: number; outUsed: number; inUsed: number }>();
  panel.columns.forEach((column, col) => {
    let y = 0;
    column.forEach((node) => {
      const h = hh(node.value);
      placed.set(node.key, { node, x: xs[col], y, h, col, outUsed: 0, inUsed: 0 });
      y += Math.max(h + P_GAP, P_LABEL_ROOM);
    });
  });
  const bands = panel.links.map((link) => {
    const from = placed.get(link.from)!;
    const to = placed.get(link.to)!;
    const h = hh(link.value);
    const fy = from.y + from.outUsed;
    const ty = to.y + to.inUsed;
    from.outUsed += h;
    to.inUsed += h;
    const x1 = from.x + P_BAR;
    const x2 = to.x;
    const xm = (x1 + x2) / 2;
    return {
      out: link.out,
      d: `M${x1},${fy} C${xm},${fy} ${xm},${ty} ${x2},${ty} L${x2},${ty + h} C${xm},${ty + h} ${xm},${fy + h} ${x1},${fy + h} Z`,
    };
  });
  const nodes = [...placed.values()].map((item) => ({
    ...item,
    labelWidth: (item.col + 1 < xs.length ? xs[item.col + 1] : 100) - item.x - P_BAR - 2,
  }));
  return { nodes, bands };
}

function PhoneFlowFigure({ lines, stage, label }: { lines: FlowLines; stage: Stage; label: string }) {
  const panels = phonePanels(lines);
  const current = Math.max(1, stage.reached);
  return (
    <div className={styles.phoneFigure}>
      {panels.map((panel, index) => {
        const step = index + 1;
        const { nodes, bands } = placePanel(panel);
        return (
          <div key={step} className={styles.panel} data-active={step === current || undefined}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={styles.svg} aria-hidden="true" focusable="false">
              {bands.map((band, bandIndex) => (
                <Reveal key={bandIndex} stage={stage} at={step} as="g" variant="grow-x">
                  <path d={band.d} className={band.out ? styles.linkOut : styles.link} />
                </Reveal>
              ))}
              {nodes.map((item) => (
                <Reveal key={item.node.key} stage={stage} at={step} as="g" variant="fade">
                  <rect x={item.x} y={item.y} width={P_BAR} height={item.h} className={item.node.out ? styles.nodeOut : styles.node} />
                </Reveal>
              ))}
            </svg>
            {nodes.map((item) => (
              <Reveal key={item.node.key} stage={stage} at={step} variant="fade" className={styles.label}>
                <span
                  className={styles.phoneLabel}
                  style={{ top: `${item.y}%`, left: `${item.x + P_BAR + 1}%`, maxWidth: `${item.labelWidth}%` }}
                >
                  <span>{copy.names[item.node.key].replaceAll("/", "/​")}</span>
                  <b>{formatBillions(item.node.value)}</b>
                </span>
              </Reveal>
            ))}
          </div>
        );
      })}
      <span className={styles.phoneLegend}>
        <span aria-hidden="true">■</span> {label}
        <small data-rounding-note="">{roundedSumNote}</small>
      </span>
    </div>
  );
}

export function RevenueFlow({
  lines,
  companyName,
  fiscalYear,
  steps,
  phoneSteps,
}: {
  lines: FlowLines;
  companyName: string;
  fiscalYear: number;
  /** The two desktop step texts; they carry every number in words. */
  steps: [ReactNode, ReactNode];
  /** The three phone step texts, one per phone chart step. */
  phoneSteps: [ReactNode, ReactNode, ReactNode];
}) {
  const stage = useStage(2, { autoplay: false });
  const phoneStage = useStage(3, { autoplay: false });
  if (!canDrawFlow(lines)) {
    return (
      <div className={styles.fallback}>
        <p>{copy.notDrawn}</p>
        <ol>{steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
        <small data-rounding-note="">{roundedSumNote}</small>
      </div>
    );
  }
  const legend = `${companyName} reported · FY${fiscalYear} income statement`;
  // Both are in the page; CSS shows one per screen size. The hidden one never
  // scrolls into view, so it never plays, and it is out of the accessibility tree.
  return (
    <>
      <div className={styles.desktopOnly}>
        <StepStory
          stage={stage}
          label={copy.label(companyName, fiscalYear)}
          figure={<FlowFigure lines={lines} stage={stage} label={legend} />}
          steps={steps}
        />
      </div>
      <div className={styles.phoneOnly}>
        <StepStory
          stage={phoneStage}
          label={copy.label(companyName, fiscalYear)}
          figure={<PhoneFlowFigure lines={lines} stage={phoneStage} label={legend} />}
          steps={phoneSteps}
        />
      </div>
    </>
  );
}
