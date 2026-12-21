import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isKoreanPath } from "@/lib/locale-path";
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

  // Render the page shell immediately. The list loads from the cached API
  // so login is not blocked by the royalty sheet snapshot.
  return <RoyaltiesClient initialData={null} initialError="" />;
}
