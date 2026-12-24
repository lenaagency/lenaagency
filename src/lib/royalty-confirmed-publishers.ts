/**
 * Owner-confirmed publishers that may appear on the royalty report site.
 * Add a row here when another publisher is confirmed. Matching uses login id
 * (and the same value as publisher_id, ignoring case). Names are for review only.
 */
export const CONFIRMED_ROYALTY_PUBLISHERS = [
  { loginId: "p065", name: "전나무숲" },
  { loginId: "p001", name: "국민서관" },
  { loginId: "p021", name: "르네상스" },
  { loginId: "p023", name: "마리앤미" },
  { loginId: "p048", name: "스푼북" },
  { loginId: "p080", name: "키움" },
  { loginId: "p102", name: "한림출판사" },
  { loginId: "p019", name: "로이북스" },
  { loginId: "p029", name: "반올림" },
  { loginId: "p032", name: "북멘토" },
  { loginId: "p042", name: "삼성당" },
  { loginId: "p053", name: "오팬하우스" },
  { loginId: "p058", name: "이젠미디어" },
  { loginId: "p064", name: "작은코도마뱀" },
  { loginId: "p070", name: "지양사" },
  { loginId: "p073", name: "책읽는곰" },
  { loginId: "p085", name: "틔움" },
  { loginId: "p095", name: "풀과바람" },
  { loginId: "p107", name: "M31" },
] as const;

const CONFIRMED_LOGIN_IDS = new Set(
  CONFIRMED_ROYALTY_PUBLISHERS.map((item) => item.loginId.trim().toLowerCase())
);

export function normalizePublisherKey(value: string | undefined | null): string {
  return (value || "").trim().toLowerCase();
}

/** True when this login id or publisher_id is on the confirmed list. */
export function isConfirmedRoyaltyPublisher(value: string | undefined | null): boolean {
  const key = normalizePublisherKey(value);
  return Boolean(key) && CONFIRMED_LOGIN_IDS.has(key);
}

export function isConfirmedPublisherAccount(account: {
  publisherId?: string | null;
  loginId?: string | null;
}): boolean {
  return (
    isConfirmedRoyaltyPublisher(account.publisherId) ||
    isConfirmedRoyaltyPublisher(account.loginId)
  );
}

export function confirmedPublisherAccounts<T extends { publisherId?: string; loginId?: string }>(
  publishers: T[]
): T[] {
  return publishers.filter((item) => isConfirmedPublisherAccount(item));
}

export function confirmedRoyaltyRows<T extends { publisherId?: string }>(rows: T[]): T[] {
  return rows.filter((row) => isConfirmedRoyaltyPublisher(row.publisherId));
}

function publisherNameKeys(name: string): string[] {
  const raw = name.trim();
  if (!raw) return [];
  const keys = new Set<string>([raw]);
  const stripped = raw.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (stripped) keys.add(stripped);
  return Array.from(keys);
}

/**
 * Keep issues for confirmed publishers only.
 * Prefer contract_id → publisher_id. Fall back to publisher name aliases
 * collected from confirmed publisher and contract rows.
 */
export function confirmedRoyaltyIssues<
  TIssue extends { contractId?: string; publisherName?: string },
  TRow extends { contractId?: string; publisherId?: string; publisherName?: string },
  TPublisher extends { publisherId?: string; loginId?: string; name?: string },
>(issues: TIssue[], contracts: TRow[], publishers: TPublisher[]): TIssue[] {
  const confirmedContracts = confirmedRoyaltyRows(contracts);
  const confirmedAccounts = confirmedPublisherAccounts(publishers);
  const confirmedContractIds = new Set(
    confirmedContracts.map((row) => (row.contractId || "").trim()).filter(Boolean)
  );
  const hiddenContractIds = new Set(
    contracts
      .filter((row) => !isConfirmedRoyaltyPublisher(row.publisherId))
      .map((row) => (row.contractId || "").trim())
      .filter(Boolean)
  );
  const confirmedNames = new Set<string>();
  for (const account of confirmedAccounts) {
    for (const key of publisherNameKeys(account.name || "")) confirmedNames.add(key);
  }
  for (const row of confirmedContracts) {
    for (const key of publisherNameKeys(row.publisherName || "")) confirmedNames.add(key);
  }
  for (const item of CONFIRMED_ROYALTY_PUBLISHERS) {
    for (const key of publisherNameKeys(item.name)) confirmedNames.add(key);
  }

  return issues.filter((issue) => {
    const contractId = (issue.contractId || "").trim();
    if (contractId && confirmedContractIds.has(contractId)) return true;
    if (contractId && hiddenContractIds.has(contractId)) return false;
    const names = publisherNameKeys(issue.publisherName || "");
    return names.some((name) => confirmedNames.has(name));
  });
}
