"use client";

import Link from "@/components/LocaleLink";
import { useLang } from "@/context/LangContext";

export default function PrivacyPage() {
  const { t } = useLang();

  return (
    <>
      <div className="page-hero">
        <div className="container">
          <div className="breadcrumb">
            <Link href="/">{t("Home", "홈")}</Link> /{" "}
            <span>{t("Privacy notice", "개인정보 안내")}</span>
          </div>
          <h1>{t("Privacy notice", "개인정보 안내")}</h1>
          <p>
            {t(
              "How LENA Agency uses the details you send on this website.",
              "이 웹사이트에서 보내 주신 정보를 레나에이전시가 어떻게 쓰는지 안내합니다."
            )}
          </p>
        </div>
      </div>

      <section className="section">
        <div className="container about-prose">
          <h2>{t("Newsletter", "뉴스레터")}</h2>
          <p>
            {t(
              "The newsletter form asks for your name, company, and email so we can send the lists you choose and confirm a subscription.",
              "뉴스레터 신청서는 선택하신 목록을 보내고 구독을 확인하기 위해 이름, 회사, 이메일을 받습니다."
            )}
          </p>
          <h2>{t("Inquiry", "문의하기")}</h2>
          <p>
            {t(
              "The inquiry form asks for your name, company, email, and message so we can reply to your rights question.",
              "문의 신청서는 판권 문의에 답하기 위해 이름, 회사, 이메일, 메시지를 받습니다."
            )}
          </p>
          <h2>{t("Retention", "보관")}</h2>
          <p>
            {t(
              "We keep these details only as long as needed to send the newsletter or answer the inquiry. You can unsubscribe from the email footer or write to us to ask for a correction.",
              "이 정보는 뉴스레터 발송이나 문의 답변에 필요한 동안만 보관합니다. 메일 하단에서 수신을 해지하거나, 정정을 요청하실 수 있습니다."
            )}
          </p>
        </div>
      </section>
    </>
  );
}
