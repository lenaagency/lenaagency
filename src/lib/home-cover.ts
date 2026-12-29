import fs from "fs";
import path from "path";

/** Prefer a compressed local homepage cover when one has been prepared. */
export function homeCoverPath(bookId: string, fallback?: string): string | undefined {
  if (!bookId) return fallback;
  const file = path.join(process.cwd(), "public", "covers", "home", `${bookId}.jpg`);
  try {
    if (fs.existsSync(file)) return `/covers/home/${bookId}.jpg`;
  } catch {
    /* keep the sheet cover */
  }
  return fallback;
}
