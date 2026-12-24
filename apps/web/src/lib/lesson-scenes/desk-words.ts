// What is on the desk, in words: for people who don't see the paper, and for
// "All steps as text".
import type { Evidence, Scene } from "../paper-scene.ts";

export const saidBy: Record<Evidence, string> = { reported: "company reported", calculated: "FinPath calculated", yours: "you chose it", none: "not available" };

export function deskRows(scene: Scene): string[] {
  return scene.items.flatMap((item): string[] => {
    switch (item.kind) {
      case "strip":
        return item.name || item.value ? [`${[item.name, item.value].filter(Boolean).join(": ")} (${saidBy[item.ev]})`] : [];
      case "unchecked":
        return [`${item.name}: ${item.reason}`];
      case "waiting":
        return [`${item.name}: not unrolled yet`];
      case "chip":
        return [`${item.name}: ${item.value} (${saidBy[item.ev]})`];
      case "caption":
        return [[item.value, item.text].filter(Boolean).join(" ") + (item.ev ? ` (${saidBy[item.ev]})` : "")];
      case "ticket":
        return [`${item.name}: ${item.detail}`];
      case "note":
        return [`${item.name}: ${item.value} (${saidBy.yours})`];
      case "slip":
        return [`${item.name}: ${item.value} (${saidBy[item.ev]})`];
      case "sheet":
        return [`${item.title}, ${item.detail}: ${item.lines.map((line) => `${line.name} ${line.value}`).join(", ")} (${saidBy.reported})`];
      case "flag":
        return [`Your guess: ${item.text}`];
      default:
        return [];
    }
  });
}
