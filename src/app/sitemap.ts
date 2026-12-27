import type { MetadataRoute } from "next";
import { getSheetsCsvUrls, parseCsv } from "@/lib/sheets-export";
import { localizeHref, SITE_ORIGIN } from "@/lib/locale-path";

export const dynamic = "force-dynamic";

const STATIC_PATHS = [
  "/",
  "/about",
  "/contact",
  "/import",
  "/export",
  "/export/authors",
  "/rights-guides",
  "/newsletter",
];

async function titlePaths(): Promise<string[]> {
  const url = getSheetsCsvUrls()[0];
  if (!url) return [];
  const res = await fetch(
    `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`,
    { cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = parseCsv(await res.text());
  const idAt = (rows[0] || []).findIndex(
    (header) => header.trim().toLowerCase() === "id"
  );
  if (idAt < 0) return [];
  const paths: string[] = [];
  for (const row of rows.slice(1)) {
    const id = (row[idAt] || "").trim();
    if (id) paths.push(`/export/${encodeURIComponent(id)}`);
  }
  return paths;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let books: string[] = [];
  try {
    books = await titlePaths();
  } catch {
    books = [];
  }
  return [...STATIC_PATHS, ...books].flatMap((path) => {
    const en = path === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
    const ko = `${SITE_ORIGIN}${localizeHref(path, "ko")}`;
    const languages = { en, ko, "x-default": en };
    return [
      { url: en, alternates: { languages } },
      { url: ko, alternates: { languages } },
    ];
  });
}
