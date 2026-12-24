"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";

/** Prefetch the royalty list after login so the royalties page can reuse the cached snapshot. */
export default function RoyaltyWarmup() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== "authenticated") return;
    const year = String(new Date().getFullYear());
    void fetch(`/api/royalties?year=${encodeURIComponent(year)}`, { cache: "no-store" }).catch(
      () => {
        /* the royalties page will retry if this warm-up fails */
      }
    );
  }, [status]);

  return null;
}
