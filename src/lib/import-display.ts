/** Display cleanup for licensed-title cards. Does not change sheet values. */
export function displayImportTitle(title: string): string {
  let value = title.replace(/[\u200b\uFEFF]/g, "").trim();
  value = value.replace(/\s+written$/i, "");
  value = value.replace(/\s+by\s+.+$/i, "");
  const inverted = value.match(/^(.*),\s*THE$/i);
  if (inverted) value = `THE ${inverted[1]}`;
  return value;
}

export function displayImportAuthor(author: string): string {
  const value = author.replace(/[\u200b\uFEFF]/g, "").trim();
  if (!value || value === "—" || value === "-") return "";
  return value.replace(/\s+and$/i, "");
}
