"use client";

import { Suspense } from "react";
import Link from "@/components/LocaleLink";
import { useSearchParams } from "next/navigation";
import { useLang } from "@/context/LangContext";
import NewsletterSubscribe from "@/components/NewsletterSubscribe";
import { safeExportNext } from "@/lib/export-access";

function NewsletterScreen() {
  const { t } = useLang();
  const searchParams = useSearchParams();
  const nextPath = safeExportNext(searchParams.get("next"));
  const catalogGate = Boolean(nextPath);
  const copy = (en: string, ko: string) => t(en, ko);

  return (
    <>
      <div className="page-hero">
        <div className="container">
          <div className="breadcrumb">
            <Link href="/">{copy("Home", "홈")}</Link> /{" "}
            <span>{copy("Newsletter", "뉴스레터")}</span>
          </div>
          <h1>{copy("Newsletter", "뉴스레터")}</h1>
          <p>
            {catalogGate
              ? copy(
                  "Subscribe to the English newsletter to see the full rights list and title details.",
                  "수출 목록과 도서 상세를 보시려면 해외 출판사용 영문 뉴스레터를 구독해 주세요."
                )
              : copy(
                  "Only publishers outside Korea can subscribe.",
                  "한국 출판사만 신청 가능합니다."
                )}{" "}
            {catalogGate
              ? copy("Choose a list below.", "아래에서 목록을 골라 주세요.")
              : copy("Pick the list you want.", "원하시는 리스트를 골라주세요.")}
          </p>
        </div>
      </div>

      <section className="section">
        <div className="container contact-form-only">
          <NewsletterSubscribe
            showTitle={false}
            showLead={false}
            forceLang={catalogGate ? "en" : undefined}
            nextPath={catalogGate ? nextPath : null}
          />
        </div>
      </section>
    </>
  );
}

export default function NewsletterPage() {
  return (
    <Suspense
      fallback={
        <div className="container" style={{ padding: "48px 0" }}>
          <div className="empty-state">…</div>
        </div>
      }
    >
      <NewsletterScreen />
    </Suspense>
  );
}
