import { loadHomeExportTitles } from "@/lib/home-export";
import HomeClient from "./home-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const books = await loadHomeExportTitles();
  return <HomeClient books={books} />;
}
