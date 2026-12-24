import { capital, inWords } from "./write.ts";

/** "Four to go." */
export function toGo(count: number): string {
  return count > 0 ? `${capital(inWords(count))} to go.` : "All five lines are on your sheet. In lesson 15 you add what you think of each one.";
}
