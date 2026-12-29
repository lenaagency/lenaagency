"use client";

import Link from "@/components/LocaleLink";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useLang } from "@/context/LangContext";
import { stripLocale } from "@/lib/locale-path";

const NAV = [
  { href: "/", en: "Home", ko: "홈", key: "home" },
  { href: "/about", en: "About", ko: "소개", key: "about" },
  { href: "/import", en: "Licensed", ko: "수입", key: "import" },
  { href: "/export", en: "For Sales", ko: "수출", key: "export" },
  { href: "/rights-guides", en: "Rights Guides", ko: "라이츠 가이드", key: "rights-guides" },
  { href: "/royalties", en: "Royalties", ko: "인세보고", key: "royalties" },
  { href: "/newsletter", en: "Newsletter", ko: "뉴스레터", key: "newsletter" },
] as const;

export default function Header() {
  const pathname = stripLocale(usePathname() || "/");
  const { lang, setLang, t } = useLang();
  const isKo = lang === "ko";
  const [open, setOpen] = useState(false);

  const isActive = (key: string, href: string) => {
    if (key === "home") return pathname === "/";
    if (key === "export") return pathname.startsWith("/export");
    if (key === "rights-guides") return pathname.startsWith("/rights-guides");
    if (key === "import") return pathname.startsWith("/import");
    if (key === "royalties")
      return pathname.startsWith("/royalties") || pathname.startsWith("/login");
    return pathname === href || pathname.startsWith(href + "/");
  };

  return (
    <header className={`site-header${open ? " is-open" : ""}`} id="top">
      <div className="wrap header-inner">
        <Link
          className="brand"
          href="/"
          aria-label={isKo ? "LENA Agency / 레나에이전시" : "LENA Agency"}
        >
          <span className="brand-line">
            <span className="brand-lena">LENA</span>
            <span className="brand-agency">Agency</span>
          </span>
          {isKo ? <span className="brand-ko">레나에이전시</span> : null}
        </Link>

        <nav className="nav" id="site-nav" aria-label={t("Primary", "주요 메뉴")}>
          {NAV.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={isActive(item.key, item.href) ? "is-active" : ""}
              title={
                item.key === "export"
                  ? t(
                      "Newsletter subscription required",
                      "뉴스레터 구독이 필요합니다"
                    )
                  : undefined
              }
              onClick={() => setOpen(false)}
            >
              {t(item.en, item.ko)}
            </Link>
          ))}
          <Link
            href="/contact"
            className={`nav-inquiry-mobile${pathname.startsWith("/contact") ? " is-active" : ""}`}
            onClick={() => setOpen(false)}
          >
            {t("Inquiry", "문의하기")}
          </Link>
        </nav>

        <div className="header-actions">
          <div className="lang-toggle" role="group" aria-label={t("Language", "언어")}>
            <button
              type="button"
              className={`lang-btn${lang === "en" ? " is-current" : ""}`}
              onClick={() => setLang("en")}
            >
              EN
            </button>
            <span className="lang-sep" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              className={`lang-btn${lang === "ko" ? " is-current" : ""}`}
              onClick={() => setLang("ko")}
            >
              KO
            </button>
          </div>
          <Link
            className="btn btn-inquiry"
            href="/contact"
            onClick={() => setOpen(false)}
          >
            {t("Inquiry", "문의하기")}
          </Link>
          <button
            className="menu-toggle"
            aria-label={open ? t("Close menu", "메뉴 닫기") : t("Menu", "메뉴")}
            aria-expanded={open}
            aria-controls="site-nav"
            type="button"
            onClick={() => setOpen((v) => !v)}
          >
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}
