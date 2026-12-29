import { NextResponse } from "next/server";
import { loadHomeExportTitles } from "@/lib/home-export";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/home-export-titles
 * Public homepage cards only: 12 titles and the fields the home screen shows.
 */
export async function GET() {
  const titles = await loadHomeExportTitles();
  return NextResponse.json(
    {
      count: titles.length,
      titles,
      updatedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
