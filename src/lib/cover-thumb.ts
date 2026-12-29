import { normalizeCoverUrl } from "@/lib/cover-url";

/** Smaller Google-hosted cover for list and home cards. */
export function coverThumbUrl(
  raw: string | undefined,
  width = 800
): string | undefined {
  const url = normalizeCoverUrl(raw);
  if (!url) return undefined;
  if (url.includes("googleusercontent.com") && !/[?&]/.test(url) && !url.includes("=")) {
    return `${url}=w${width}`;
  }
  return url;
}
