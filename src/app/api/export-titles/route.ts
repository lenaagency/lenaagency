import { NextResponse } from "next/server";
import { loadExportCatalog } from "@/lib/export-catalog";
import { hasExportCatalogAccess } from "@/lib/require-export-access";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = {
  headers: {
    "Cache-Control": "no-store, max-age=0",
  },
};

/**
 * GET /api/export-titles
 * Full catalog details are limited to newsletter subscribers and admins.
 * The public homepage uses /api/home-export-titles instead.
 */
export async function GET() {
  if (!(await hasExportCatalogAccess())) {
    return NextResponse.json(
      { error: "Subscription required" },
      { status: 401, ...NO_STORE }
    );
  }

  const catalog = await loadExportCatalog();
  const withPreview = catalog.titles.filter(
    (t) => t.previewImages && t.previewImages.length > 0
  ).length;

  return NextResponse.json(
    {
      source: catalog.source,
      count: catalog.titles.length,
      titles: catalog.titles,
      categories: catalog.categories,
      categoriesSource: catalog.categoriesSource,
      updatedAt: new Date().toISOString(),
      error: catalog.error,
      note:
        catalog.source === "static"
          ? "Set GOOGLE_SHEETS_ID or GOOGLE_SHEETS_EXPORT_CSV_URL to use Google Sheets"
          : undefined,
      previewHint:
        catalog.source === "google_sheets" && withPreview === 0
          ? "No preview images yet. Add Titles columns preview1–preview4 (Drive share links), or put files in public/previews/{id}/1.png"
          : undefined,
    },
    NO_STORE
  );
}
