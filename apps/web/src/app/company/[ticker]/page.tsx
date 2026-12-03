import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { V3Explore } from "@/components/v3/explore";
import { Unavailable, V3Page, v3Styles as styles } from "@/components/v3/ui";
import { loadExplore } from "@/lib/v3-explore";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/company/[ticker]">): Promise<Metadata> {
  const { ticker } = await params;
  return {
    title: `${ticker.toUpperCase()} · Explore`,
    description: "A reviewed company's annual SEC records, with sources.",
  };
}

export default async function CompanyResearchPage({ params }: PageProps<"/company/[ticker]">) {
  const { ticker } = await params;
  const data = await loadExplore(ticker);
  if (data.state === "not-found") notFound();
  if (data.state === "registry-unavailable") {
    return (
      <V3Page>
        <div className={styles.lessonTop}>
          <nav className={styles.crumb} aria-label="Breadcrumb">
            <Link href="/explore">Explore</Link>
          </nav>
          <h1 className={styles.lessonTitle}>Company research is temporarily unavailable.</h1>
          <Unavailable>
            FinPath could not reach its public-data service. No financial values are shown. Try again after the service reconnects.
          </Unavailable>
        </div>
      </V3Page>
    );
  }
  return <V3Explore data={data} />;
}
