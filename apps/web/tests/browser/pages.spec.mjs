/* Every main page opens properly, on a phone and on a 1440px desktop. */

import { expect, open, test } from "./fixtures.mjs";
import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";

// Honest gaps: statements FinPath has not reviewed for these companies.
const expectedUnavailable = {
  "/company/wmt": [
    "○ No reviewed income statement for this company yet.",
    "○ No reviewed cash flow statement for this company yet.",
  ],
};

const paths = [
  "/",
  "/learn",
  "/explore",
  "/company/aapl",
  "/company/msft",
  "/company/wmt",
  ...lessonCatalog.map((lesson) => lesson.href),
  // Lessons 6-8 read Microsoft's own statement too.
  ...["operating-cash-flow", "investing-financing-cash-flow", "free-cash-flow"].map(
    (slug) => `/learn/company-analysis/${slug}?company=msft`,
  ),
];

test("the catalog still has 15 lessons", () => {
  expect(lessonCatalog).toHaveLength(15);
});

for (const path of paths) {
  test(`${path} opens with one H1, no sideways scroll and no unexpected gap`, async ({ page }) => {
    const response = await open(page, path);
    expect(response.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    // Every "we don't have this" message carries data-unavailable.
    const gaps = await page.locator('[data-unavailable], [class*="_unavailable"]').allTextContents();
    expect(gaps.map((text) => text.trim())).toEqual(expectedUnavailable[path] ?? []);
  });
}
