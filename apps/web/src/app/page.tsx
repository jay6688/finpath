import { Home } from "@/components/home/home";
import { loadHome } from "@/lib/v3-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  return <Home data={await loadHome()} />;
}
