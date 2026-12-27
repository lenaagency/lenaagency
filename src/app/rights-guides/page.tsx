"use client";

import Link from "@/components/LocaleLink";
import { RightsGuideActions } from "@/components/RightsGuideActions";
import { useLang } from "@/context/LangContext";
import { RIGHTS_GUIDES } from "@/lib/rights-guides";

export default function RightsGuidesPage() {
  const { t } = useLang();

  return (
    <>
      <div className="page-hero">
        <div className="wrap">
          <div className="breadcrumb">
            <Link href="/">{t("Home", "홈")}</Link> /{" "}
            <span>{t("Rights Guides", "라이츠 가이드")}</span>
          </div>
          <h1>{t("Rights Guides", "라이츠 가이드")}</h1>
          <p>
            {t(
              "Open or download the latest Adult and Children's rights guides.",
              "최신 성인·아동 라이츠 가이드를 보거나 다운로드하세요."
            )}
          </p>
        </div>
      </div>

      <section className="section rights-guides-section">
        <div className="wrap rights-guide-grid">
          {RIGHTS_GUIDES.map((guide) => (
            <article className="rights-guide-card" key={guide.id}>
              <p className="section-kicker">
                {guide.id === "adult"
                  ? t("ADULT", "성인")
                  : t("CHILDREN'S", "아동")}
              </p>
              <h2>{t(guide.titleEn, guide.titleKo)}</h2>
              <p>{t(guide.leadEn, guide.leadKo)}</p>
              <RightsGuideActions guide={guide} />
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
