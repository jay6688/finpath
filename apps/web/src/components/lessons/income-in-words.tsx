/* The year from sales to profit in full sentences, with every subtotal the
   filing prints. (V3.1 showed this next to a flow chart on Home.) */
import { formatBillions, roundedSumNote } from "@/components/v3/format";
import type { ReconciledIncome } from "@/lib/v3-data";

export function IncomeInWords({ income }: { income: ReconciledIncome }) {
  const line = income.lines;
  const b = (amount: number) => <b>{formatBillions(amount)}</b>;
  return (
    <>
      <h3>The whole year in words</h3>
      <p>
        In FY{income.statement.statement.fiscalYear} customers paid Apple {b(line["total-net-sales"])}. Its income statement splits that into cost of sales,{" "}
        {b(line["total-cost-of-sales"])}, and gross margin, {b(line["gross-margin"])}. Operating expenses of {b(line["total-operating-expenses"])} leave
        operating income of {b(line["operating-income"])}. Other income/(expense), net of {b(line["other-income-expense-net"])} gives income before taxes of{" "}
        {b(line["income-before-income-taxes"])}. After income tax of {b(line["income-tax-provision"])}, net income is {b(line["net-income"])}.
      </p>
      <p data-rounding-note="">{roundedSumNote}</p>
    </>
  );
}
