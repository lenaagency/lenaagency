import fs from "fs";
import path from "path";

const COVER_EXTS = ["jpg", "jpeg", "png", "webp"] as const;

/**
 * Resolve a local cover in public/covers when the sheet omits a URL
 * or the static fallback has no cover field.
 *
 * Tries `{id}.{ext}` first, then a few known filename aliases.
 */
const COVER_ALIASES: Record<string, string> = {
  "teacher-speech-skills": "teacher-communication-skills.png",
  "lend-you-the-museum-italy": "land-you-the-museum-italy.jpg",
  "lend-you-the-museum-nordic": "land-you-the-museum-nordic.jpg",
  "punee-topping-weaning": "ppeoni-topping-weaning.jpg",
};

export function localCoverPath(bookId: string): string | undefined {
  if (!bookId) return undefined;
  const root = path.join(process.cwd(), "public", "covers");

  const alias = COVER_ALIASES[bookId];
  if (alias) {
    try {
      if (fs.existsSync(path.join(root, alias))) return `/covers/${alias}`;
    } catch {
      /* ignore */
    }
  }

  for (const ext of COVER_EXTS) {
    const name = `${bookId}.${ext}`;
    try {
      if (fs.existsSync(path.join(root, name))) return `/covers/${name}`;
    } catch {
      /* ignore */
    }
  }
  return undefined;
}

/** Fill empty cover fields from files already stored in public/covers. */
export function withLocalCovers<T extends { id: string; cover?: string }>(
  titles: T[]
): T[] {
  return titles.map((title) => {
    if (title.cover?.trim()) return title;
    const local = localCoverPath(title.id);
    if (!local) return title;
    return { ...title, cover: local };
  });
}
