import { NextResponse } from "next/server";
import { LENA } from "@/lib/data";
import {
  EXPORT_CATEGORIES,
  withNormalizedCategories,
} from "@/lib/export-categories";
import { withNormalizedSeries } from "@/lib/export-series";
import { visibleExportTitles } from "@/lib/export-visibility";
import { withLocalCovers } from "@/lib/local-covers";
import { withLocalPreviews } from "@/lib/local-previews";
import {
  fetchExportCatalogFromSheet,
  getSheetsCsvUrl,
} from "@/lib/sheets-export";
import type { ExportTitle } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = {
  headers: {
    "Cache-Control": "no-store, max-age=0",
  },
};

function assembleTitles(raw: ExportTitle[]) {
  return withLocalCovers(withLocalPreviews(raw))
    .map(withNormalizedCategories)
    .map(withNormalizedSeries);
}

/**
 * GET /api/export-titles
 * The Titles sheet is the only catalog when it is configured.
 * A deleted row is absent on the next fetch. Static data is used only
 * when no sheet is configured.
 *
 * Every published title is included (`listed: true`).
 * Unpublished drafts are omitted. Rights-sold status is not a filter.
 */
export async function GET() {
  const sheetConfigured = Boolean(getSheetsCsvUrl());

  if (!sheetConfigured) {
    const staticTitles = visibleExportTitles(assembleTitles(LENA.exportTitles));
    return NextResponse.json(
      {
        source: "static",
        count: staticTitles.length,
        titles: staticTitles,
        categories: EXPORT_CATEGORIES,
        categoriesSource: "static",
        updatedAt: new Date().toISOString(),
        note: "Set GOOGLE_SHEETS_ID or GOOGLE_SHEETS_EXPORT_CSV_URL to use Google Sheets",
      },
      NO_STORE
    );
  }

  try {
    const catalog = await fetchExportCatalogFromSheet();
    const titles = visibleExportTitles(assembleTitles(catalog?.titles ?? []));
    const withPreview = titles.filter(
      (t) => t.previewImages && t.previewImages.length > 0
    ).length;
    return NextResponse.json(
      {
        source: "google_sheets",
        count: titles.length,
        titles,
        categories: catalog?.categories ?? EXPORT_CATEGORIES,
        categoriesSource: catalog?.categoriesSource ?? "static",
        updatedAt: new Date().toISOString(),
        previewHint:
          withPreview === 0
            ? "No preview images yet. Add Titles columns preview1–preview4 (Drive share links), or put files in public/previews/{id}/1.png"
            : undefined,
      },
      NO_STORE
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[export-titles]", message);
    return NextResponse.json(
      {
        source: "google_sheets",
        count: 0,
        titles: [],
        categories: EXPORT_CATEGORIES,
        categoriesSource: "static",
        updatedAt: new Date().toISOString(),
        error: message,
      },
      NO_STORE
    );
  }
}
