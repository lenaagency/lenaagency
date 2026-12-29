import "server-only";
import { bookCategoryIds } from "@/lib/export-categories";
import { loadExportCatalog } from "@/lib/export-catalog";
import { homeCoverPath } from "@/lib/home-cover";
import type { HomeExportTitle } from "@/lib/home-export-types";
import type { ExportTitle } from "@/lib/types";

export type { HomeExportTitle };

export const HOME_COVER_COUNT = 12;

const CHILDREN_CATEGORY_IDS = new Set([
  "picturebook",
  "baby",
  "pre-school",
  "early",
  "middle",
  "teens",
  "ya",
  "all-ages",
]);

function isChildrenTitle(book: ExportTitle): boolean {
  return bookCategoryIds(book).some((id) => CHILDREN_CATEGORY_IDS.has(id));
}

export function pickHomeFeatured(
  titles: ExportTitle[],
  count: number
): ExportTitle[] {
  const withCover = titles.filter((book) => Boolean(book.cover));
  const adults = withCover.filter((book) => !isChildrenTitle(book));
  const children = withCover.filter(isChildrenTitle);
  const adultTarget = Math.ceil(count / 2);
  const picked: ExportTitle[] = [];

  const take = (pool: ExportTitle[], limit: number) => {
    for (const book of pool) {
      if (picked.length >= count || limit <= 0) break;
      if (picked.some((item) => item.id === book.id)) continue;
      picked.push(book);
      limit -= 1;
    }
  };

  take(adults, adultTarget);
  take(children, count - picked.length);
  take(withCover, count - picked.length);

  const adultPick = picked.filter((book) => !isChildrenTitle(book));
  const childPick = picked.filter(isChildrenTitle);
  const mixed: ExportTitle[] = [];
  const rounds = Math.max(adultPick.length, childPick.length);
  for (let i = 0; i < rounds; i += 1) {
    if (adultPick[i]) mixed.push(adultPick[i]);
    if (childPick[i]) mixed.push(childPick[i]);
  }
  return mixed.slice(0, count);
}

export function toHomeExportTitle(book: ExportTitle): HomeExportTitle {
  return {
    id: book.id,
    title: book.title,
    titleKo: book.titleKo,
    author: book.author,
    authorEn: book.authorEn,
    author2: book.author2,
    author2En: book.author2En,
    category: book.category,
    categoryLabel: book.categoryLabel,
    categoryLabelKo: book.categoryLabelKo,
    categories: book.categories,
    cover: homeCoverPath(book.id, book.cover),
  };
}

export async function loadHomeExportTitles(): Promise<HomeExportTitle[]> {
  const catalog = await loadExportCatalog();
  return pickHomeFeatured(catalog.titles, HOME_COVER_COUNT).map(toHomeExportTitle);
}
