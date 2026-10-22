import { V3Home } from "@/components/v3/home";
import { loadHome } from "@/lib/v3-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  return <V3Home data={await loadHome()} />;
}
