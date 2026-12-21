/** Last calendar day included in the 2027 renewal check. */
export const RENEWAL_WATCH_END = "2027-12-31";

export const RENEWAL_HOPE = "재계약 희망";
export const RENEWAL_END = "계약 종료";

export type RenewalChoice = typeof RENEWAL_HOPE | typeof RENEWAL_END | "";

export type ExpirationWatchKind = "expired" | "due";

export type ExpirationWatch = {
  iso: string;
  year: number;
  kind: ExpirationWatchKind;
};

/** Today in Korea, as YYYY-MM-DD. */
export function todayIsoSeoul(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function isoFromParts(year: number, month: number, day: number): string | null {
  if (!isValidYmd(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function isoFromCompact(digits: string): string | null {
  if (!/^\d{8}$/.test(digits)) return null;
  return isoFromParts(
    Number(digits.slice(0, 4)),
    Number(digits.slice(4, 6)),
    Number(digits.slice(6, 8))
  );
}

/**
 * Read a contract end date from mixed sheet text.
 * Uses a leading YYYYMMDD, or YYYY-MM-DD / YYYY.MM.DD / YYYY/MM/DD.
 * Later notes such as a second date in the same cell are ignored.
 */
export function parseExpirationDate(raw: string | null | undefined): string | null {
  const text = String(raw || "").trim();
  if (!text) return null;

  const dashed = text.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (dashed) {
    return isoFromParts(Number(dashed[1]), Number(dashed[2]), Number(dashed[3]));
  }

  const compact = text.match(/^(\d{8})(?!\d)/);
  if (compact) return isoFromCompact(compact[1]);

  const embeddedDashed = text.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (embeddedDashed) {
    return isoFromParts(
      Number(embeddedDashed[1]),
      Number(embeddedDashed[2]),
      Number(embeddedDashed[3])
    );
  }

  const embeddedCompact = text.match(/(?<!\d)(\d{8})(?!\d)/);
  if (embeddedCompact) return isoFromCompact(embeddedCompact[1]);

  return null;
}

export function normalizeRenewalChoice(raw: string | null | undefined): RenewalChoice {
  const text = String(raw || "").trim();
  if (text === RENEWAL_HOPE || text === RENEWAL_END) return text;
  return "";
}

export function isRenewalChoice(raw: unknown): raw is RenewalChoice {
  if (raw == null) return true;
  const text = String(raw).trim();
  return text === "" || text === RENEWAL_HOPE || text === RENEWAL_END;
}

/**
 * Books whose parsed end date is on or before 2027-12-31.
 * Unreadable dates are left out.
 */
export function expirationWatch(
  raw: string | null | undefined,
  today = todayIsoSeoul()
): ExpirationWatch | null {
  const iso = parseExpirationDate(raw);
  if (!iso || iso > RENEWAL_WATCH_END) return null;
  const year = Number(iso.slice(0, 4));
  return {
    iso,
    year,
    kind: iso < today ? "expired" : "due",
  };
}

export function expirationWatchLabel(
  watch: ExpirationWatch,
  lang: "en" | "ko" = "ko"
): string {
  if (watch.kind === "expired") {
    return lang === "ko" ? `계약 만료 (${watch.iso})` : `Contract ended (${watch.iso})`;
  }
  return lang === "ko"
    ? `${watch.year}년 만료 예정 (${watch.iso})`
    : `Ends in ${watch.year} (${watch.iso})`;
}

export function renewalChoiceLabel(
  choice: string | null | undefined,
  lang: "en" | "ko" = "ko"
): string {
  const value = normalizeRenewalChoice(choice);
  if (value === RENEWAL_HOPE) return lang === "ko" ? RENEWAL_HOPE : "Wants to renew";
  if (value === RENEWAL_END) return lang === "ko" ? RENEWAL_END : "End the contract";
  return lang === "ko" ? "미응답" : "No answer yet";
}

export function renewalChoiceKind(
  choice: string | null | undefined
): "hope" | "end" | "none" {
  const value = normalizeRenewalChoice(choice);
  if (value === RENEWAL_HOPE) return "hope";
  if (value === RENEWAL_END) return "end";
  return "none";
}
