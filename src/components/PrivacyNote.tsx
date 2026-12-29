"use client";

import Link from "@/components/LocaleLink";
import { useLang } from "@/context/LangContext";

export default function PrivacyNote({
  purposeEn,
  purposeKo,
}: {
  purposeEn: string;
  purposeKo: string;
}) {
  const { t } = useLang();
  return (
    <p className="form-note">
      {t(purposeEn, purposeKo)}{" "}
      <Link href="/privacy">{t("Privacy notice", "개인정보 안내")}</Link>
    </p>
  );
}
