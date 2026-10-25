# Copy backlog

Wording that is accurate but likely to confuse beginners. These are copy
items, not confirmed data defects. Fix them deliberately, with the owner,
rather than as a side effect of other work.

## Evidence inspector fallback reads like broken data

- Where: `apps/web/src/components/evidence-inspector.tsx`, the
  `evidence-fallback` paragraph (shared, so it appears in any inspector whose
  reported fact has no reviewed statement presentation, for example Total
  Liabilities in the Cash & Debt lesson).
- Current text: "FinPath can trace this number to the SEC filing, but a
  reviewed statement presentation for this company is unavailable for this
  record. …"
- Problem: "unavailable" suggests the number itself is missing or broken. In
  fact the value is traced to the filing; only the company-specific filing
  label and statement context are not shown.
- Origin: introduced in `f02a972` (2026-09-03, "simplify evidence inspector
  for beginners"); not part of the marketable-securities change `65e3bae`.
- Direction: say plainly that the number is verified against the SEC filing,
  and that only the company's own statement wording and layout are not
  recreated here. Keep the truth boundary: do not imply a reviewed
  presentation exists.

**Status: done on `redesign-v3-rollout` (Redesign V3, phase A).** The fallback
now says the number "comes directly from the company’s SEC filing data" and
that FinPath "shows it as filed, without the company’s statement layout".

## Plain-language pass (Redesign V3, phase D)

Engineering words were rewritten across the V2 lesson bodies, inspectors and
lesson content (about 110 strings): for example "Participation—not
correctness—records completion" became "Any answer finishes the lesson; this
isn’t a test", "FinPath-derived" became "FinPath calculated", "Taxonomy tag"
became "SEC data label", and "instant fact" became "a count on one day".

Kept on purpose, because they are the finance terms a learner needs:
reconciliation, weighted-average shares, diluted, non-current, accession.

Still open:

- Validation constants that the API also sends are not display copy. The
  borrowing definition "The sum of the reviewed borrowing lines used in this
  lesson." still appears in Cash & Debt More detail; changing it needs the API
  (`apps/api/app/domain/balance_sheet.py`) and the web check together.
