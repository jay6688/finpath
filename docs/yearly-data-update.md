# Yearly data update

What to touch when a company files a new Form 10-K. The reviewed year moves only
after every step passes; until then the pages keep the old year.

1. **Fixtures.** Cut the new facts from the real SEC response into
   `apps/api/tests/fixtures/sec/`. Never type or adjust a value.
2. **API.** Review the rows, then move the year in
   `apps/api/app/domain/company_registry.py`. Statements must reconcile exactly;
   check the cover-page share count and the filing's own data file for tags the
   company defined itself.
3. **Snapshots.** Refresh `apps/web/tests/*-api-snapshot.json` from the API tests.
4. **Reviewed text.** Files in `apps/web/src/content/` are bound to one filing
   (accession). Read the new filing before moving them.
5. **Lesson words.** Run `corepack pnpm test:web`. Size and direction words are
   worked out from the amounts, but read every lesson once: a sentence can be
   correct and still sound odd.
6. **Link preview.** `apps/web/src/app/opengraph-image.jpg` shows Apple's sales with
   the fiscal year on it. Make a new picture (1200 × 630) and check
   `opengraph-image.alt.txt` beside it.
7. **Browser checks.** Build, then `corepack pnpm test:browser`. The rounding check
   finds new places where rounded figures don't add up.
8. **After the release.** Open the affected pages for all three companies and look
   for unavailable states that were not there before.
