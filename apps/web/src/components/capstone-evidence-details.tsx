"use client";

// Opens one Capstone evidence record in the inspector that fits its kind:
// the business description, EPS, shares outstanding or a reported/derived fact.
import { BusinessModelEvidence } from "@/components/business-model-evidence";
import { EpsEvidenceInspector } from "@/components/eps-evidence-inspector";
import { EvidenceInspector } from "@/components/evidence-inspector";
import { SharesOutstandingEvidenceInspector } from "@/components/shares-outstanding-evidence-inspector";
import type { CapstoneData, CapstoneEvidenceRecord } from "@/lib/capstone-data";

export function EvidenceDetails({ data, record }: { data: CapstoneData; record: CapstoneEvidenceRecord }) {
  const inspection = record.inspection;
  if (inspection.kind === "narrative") {
    return <BusinessModelEvidence evidenceIds={inspection.evidenceIds} profile={data.business.profile} />;
  }
  if (inspection.kind === "eps") {
    return <EpsEvidenceInspector basis="diluted" response={inspection.response} />;
  }
  if (inspection.kind === "shares") {
    return <SharesOutstandingEvidenceInspector response={inspection.response} />;
  }
  return <EvidenceInspector evidence={inspection.evidence} id={`casebook-${record.id}`} />;
}
