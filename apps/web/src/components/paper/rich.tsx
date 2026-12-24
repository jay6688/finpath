/* One sentence with its figures. Every figure opens where it comes from. */
import { Fragment } from "react";

import type { LiveValue, Rich, Source } from "@/lib/lesson-scenes/types";

import styles from "./paper.module.css";
import { SourcePopover } from "./source-popover";

const kinds = { reported: "Reported by the company", calculated: "Calculated by FinPath", yours: "You chose it", none: "Not available" };

export function RichText({ rich, sources, fill }: { rich: Rich; sources: Record<string, Source>; fill?: (value: LiveValue) => string }) {
  return rich.map((piece, index) => {
    if (typeof piece === "string") return <Fragment key={index}>{piece}</Fragment>;
    if ("term" in piece) return <dfn key={index} className={styles.term}>{piece.term}</dfn>;
    if ("live" in piece) return <b key={index} className={styles.figure} title={kinds[piece.ev]}>{fill?.(piece.live) ?? "…"}</b>;
    const source = piece.source ? sources[piece.source] : undefined;
    return (
      <b key={index} className={styles.figure} data-ev={piece.ev} title={kinds[piece.ev]}>
        {source ? <SourcePopover provenance={source}>{piece.figure}</SourcePopover> : piece.figure}
      </b>
    );
  });
}
