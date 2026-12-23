import { readFileSync } from "node:fs";

import { businessModelProfiles } from "../src/content/business-models/index.ts";

/* Apple's newest reviewed year, exactly as the real API answers it from the SEC
   fixture. apps/api/tests/test_web_snapshot.py builds the file and fails if a
   number in it was changed by hand. */
const snapshot = JSON.parse(readFileSync(new URL("./aapl-api-snapshot.json", import.meta.url), "utf8"));

export function makeCapstoneInputs() {
  return {
    businessProfile: structuredClone(
      businessModelProfiles.find((profile) => profile.company.ticker === "AAPL"),
    ),
    ...structuredClone(snapshot),
  };
}
