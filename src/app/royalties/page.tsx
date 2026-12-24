import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth } from "@/auth";
import { isKoreanPath } from "@/lib/locale-path";
import { warmRoyaltySnapshot } from "@/lib/royalty-report-sheet";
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

  // Render the page shell immediately. Start the sheet snapshot while the
  // browser loads so the list request can reuse that in-flight read.
  after(() => warmRoyaltySnapshot(String(new Date().getFullYear())));
  return <RoyaltiesClient initialData={null} initialError="" />;
}
