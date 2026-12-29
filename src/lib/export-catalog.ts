import "server-only";
import { EXPORT_FALLBACK_TITLES } from "@/lib/export-fallback-data";
import {
  EXPORT_CATEGORIES,
  withNormalizedCategories,
  type ExportCategory,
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

export type ExportCatalog = {
  source: "static" | "google_sheets";
  titles: ExportTitle[];
  categories: ExportCategory[];
  categoriesSource: "static" | "google_sheets";
  error?: string;
};

function assembleTitles(raw: ExportTitle[]) {
  return withLocalCovers(withLocalPreviews(raw))
    .map(withNormalizedCategories)
    .map(withNormalizedSeries);
}

/** Full catalog for subscriber / admin surfaces. Never send this to the public home page. */
export async function loadExportCatalog(): Promise<ExportCatalog> {
  const sheetConfigured = Boolean(getSheetsCsvUrl());

  if (!sheetConfigured) {
    return {
      source: "static",
      titles: visibleExportTitles(assembleTitles(EXPORT_FALLBACK_TITLES)),
      categories: EXPORT_CATEGORIES,
      categoriesSource: "static",
    };
  }

  try {
    const catalog = await fetchExportCatalogFromSheet();
    return {
      source: "google_sheets",
      titles: visibleExportTitles(assembleTitles(catalog?.titles ?? [])),
      categories: catalog?.categories ?? EXPORT_CATEGORIES,
      categoriesSource: catalog?.categoriesSource ?? "static",
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[export-catalog]", message);
    return {
      source: "google_sheets",
      titles: [],
      categories: EXPORT_CATEGORIES,
      categoriesSource: "static",
      error: message,
    };
  }
}
