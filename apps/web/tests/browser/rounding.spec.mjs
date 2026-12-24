/* When the figures on screen don't add up because each was rounded, a note must
   say so beside them. Checked for all three companies on every page, in every
   state a reader can switch to. Set ROUNDING_TABLE to a file path to also write
   down each place found. */

import { appendFileSync } from "node:fs";

import { api, expect, open, test } from "./fixtures.mjs";
import { companySums, everyState, findShownSums } from "./rounding.mjs";
import { lessonCatalog } from "../../src/lib/lesson-catalog.ts";
import { roundedGapNote, roundedSumNote, unroundedGapNote } from "../../src/components/v3/format.ts";

const notes = [roundedSumNote, roundedGapNote, unroundedGapNote];
const pages = ["/", "/learn", "/explore", "/company", ...lessonCatalog.map((lesson) => lesson.href)];

// Home's year lies flat, and paper is where it belongs at once.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: "reduce" }));

for (const path of pages) {
  test(`${path}: figures that don't add up have a rounding note beside them`, async ({ page }) => {
    test.setTimeout(120_000);
    const { companies } = await api("");
    // Every company's sums on every page: Apple's figures also show when another company is chosen.
    const sums = (await Promise.all(companies.map(async (company) => (await companySums(company)).map((item) => ({ ...item, name: `${company.ticker} ${item.name}` }))))).flat();
    const fixed = ["/", "/learn", "/explore"].includes(path);
    const urls = fixed ? [path] : companies.map(({ slug }) => (path === "/company" ? `/company/${slug}` : `${path}?company=${slug}`));

    const places = new Map();
    for (const url of urls) {
      await open(page, url);
      await everyState(page, async () => {
        for (const place of await page.evaluate(findShownSums, [sums, notes])) {
          const key = [url, place.heading, place.name, place.words, place.off ? "OFF" : "adds up", place.explained ? "note" : "no note"].join(" | ");
          places.set(key, place);
        }
      });
    }
    if (process.env.ROUNDING_TABLE) {
      appendFileSync(process.env.ROUNDING_TABLE, [...places.keys()].map((key) => `${test.info().project.name} | ${key}\n`).join(""));
    }
    const unexplained = [...places].filter(([, place]) => place.off && !place.explained).map(([key]) => key);
    expect(unexplained).toEqual([]);
  });
}

test("the check sees the sum in Home's year, and notices when their note is gone", async ({ page }) => {
  const { companies } = await api("");
  const sums = await companySums(companies.find((company) => company.ticker === "AAPL"));
  await open(page, "/");
  const look = () => page.evaluate(findShownSums, [sums, notes]);

  const withNote = await look();
  expect(withNote.map((place) => place.name)).toEqual(expect.arrayContaining(["Revenue to net income"]));
  expect(withNote.every((place) => place.explained)).toBe(true);

  await page.evaluate(() => document.querySelectorAll("[data-rounding-note]").forEach((note) => note.remove()));
  expect((await look()).some((place) => place.explained)).toBe(false);
});
