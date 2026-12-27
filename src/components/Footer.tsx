"use client";

import Link from "@/components/LocaleLink";
import { useSession } from "next-auth/react";
import { LENA } from "@/lib/data";
import { useLang } from "@/context/LangContext";
import { localizeHref } from "@/lib/locale-path";
import { RIGHTS_GUIDES } from "@/lib/rights-guides";
import { RightsGuideActions } from "@/components/RightsGuideActions";

const IG = "https://www.instagram.com/lena.agency";

export default function Footer() {
  const { lang, t } = useLang();
  const { data: session } = useSession();
  const isAdmin =
    (session?.user as { role?: string } | undefined)?.role === "admin";
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <p className="footer-logo">
            LENA <span>Agency</span>
          </p>
          <p>
            {t(
              "Based in Seoul, Korea. International literary & foreign rights agency.",
              "레나에이전시 · 서울. 해외저작권 에이전시."
            )}
          </p>
          <p>
            {lang === "ko" ? LENA.agency.leadKo : LENA.agency.lead}
          </p>
          <a
            className="footer-instagram"
            href={IG}
            target="_blank"
            rel="noopener noreferrer"
          >
            Instagram
          </a>
        </div>

        <div>
          <h3>{t("CATALOG", "목록")}</h3>
          <Link href="/export">{t("Export Catalog", "수출 목록")}</Link>
          <Link href="/import">{t("Licensed Titles", "수입 도서")}</Link>
          <Link href="/rights-guides">{t("Rights Guides", "라이츠 가이드")}</Link>
          {RIGHTS_GUIDES.map((guide) => (
            <div className="footer-guide" key={guide.id}>
              <p>{t(guide.titleEn, guide.titleKo)}</p>
              <RightsGuideActions guide={guide} compact />
            </div>
          ))}
        </div>

        <div>
          <h3>{t("SERVICES", "서비스")}</h3>
          <Link href="/import">{t("Korean Rights", "해외 저작물 수입")}</Link>
          <Link href="/export">{t("Foreign Rights", "한국 저작물 수출")}</Link>
          <Link href="/about#services">{t("Co-production", "공동제작")}</Link>
          <Link href="/about#services">{t("IP Licensing", "IP 상담")}</Link>
        </div>

        <div>
          <h3>{t("PARTNERS", "파트너")}</h3>
          <Link href="/royalties">
            {t("Royalty Reporting Portal", "인세보고 포털")}
          </Link>
          <Link href="/newsletter">{t("Newsletter", "뉴스레터")}</Link>
          <Link href="/contact">{t("Inquiry", "문의하기")}</Link>
          <a href={localizeHref("/login", lang)}>
            {t("Member login", "회원 로그인")}
          </a>
          {isAdmin ? (
            <>
              <Link href="/import">{t("Licensed", "수입")}</Link>
              <Link href="/export">{t("For Sales", "수출")}</Link>
            </>
          ) : null}
        </div>
      </div>
      <div className="wrap footer-base">
        <p>
          {lang === "ko"
            ? `© ${year} LENA Agency · 레나에이전시. All rights reserved.`
            : `© ${year} LENA Agency. All rights reserved.`}
        </p>
      </div>
    </footer>
  );
}
