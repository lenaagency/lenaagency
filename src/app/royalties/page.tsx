import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isKoreanPath } from "@/lib/locale-path";
import { loadRoyaltyPageData, type RoyaltyPageData } from "@/lib/royalty-page-data";
import RoyaltiesClient from "./royalties-client";

export default async function RoyaltiesPage() {
  const session = await auth();
  if (!session?.user?.email) {
    const pathname = (await headers()).get("x-lena-path") || "";
    redirect(
      isKoreanPath(pathname)
        ? "/kr/login?callbackUrl=/kr/royalties"
        : "/login?callbackUrl=/royalties"
    );
  }

  const year = String(new Date().getFullYear());
  const user = {
    email: session.user.email,
    name: session.user.name,
    role: session.user.role ?? "publisher",
    org: session.user.org ?? "",
  };

  let initialData: RoyaltyPageData | null = null;
  let initialError = "";
  try {
    initialData = await loadRoyaltyPageData(user, year, false);
    if (initialData.error) initialError = initialData.error;
  } catch (err) {
    initialError = err instanceof Error ? err.message : "Sheet read failed";
  }

  return <RoyaltiesClient initialData={initialData} initialError={initialError} />;
}
