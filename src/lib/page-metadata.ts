import { isKoreanPath, stripLocale } from "@/lib/locale-path";

type PageCopy = {
  titleEn: string;
  titleKo: string;
  descriptionEn: string;
  descriptionKo: string;
};

const PAGES: Record<string, PageCopy> = {
  "/": {
    titleEn: "LENA Agency · Literary and foreign rights",
    titleKo: "레나에이전시 · 문학 및 해외저작권 에이전시",
    descriptionEn:
      "Seoul literary agency representing Korean and international publishers. Translation rights, co-production, and rights sales.",
    descriptionKo:
      "서울의 문학 및 해외저작권 에이전시. 한국과 세계 출판사를 잇는 번역 판권, 공동제작, 수출 상담.",
  },
  "/about": {
    titleEn: "About LENA Agency",
    titleKo: "레나에이전시 소개",
    descriptionEn:
      "Founded in 2019 in Seoul, LENA Agency places international books with Korean publishers and Korean titles with partners abroad.",
    descriptionKo:
      "2019년 서울에서 설립된 레나에이전시. 해외 도서를 한국 출판사에, 한국 도서를 세계 파트너에게 전합니다.",
  },
  "/contact": {
    titleEn: "Inquiry · LENA Agency",
    titleKo: "문의하기 · 레나에이전시",
    descriptionEn:
      "Send a title, territory, or rights question to LENA Agency. We reply with a clear next step.",
    descriptionKo:
      "도서, 지역, 판권 문의를 레나에이전시에 남겨 주세요. 다음 단계를 안내해 드립니다.",
  },
  "/import": {
    titleEn: "Licensed titles · LENA Agency",
    titleKo: "수입 도서 · 레나에이전시",
    descriptionEn:
      "Highlights of international titles LENA Agency has licensed and published in Korea.",
    descriptionKo:
      "레나에이전시가 계약하고 한국에서 출간한 해외 도서 하이라이트입니다.",
  },
  "/rights-guides": {
    titleEn: "Rights guides · LENA Agency",
    titleKo: "라이츠 가이드 · 레나에이전시",
    descriptionEn:
      "Open the latest LENA Agency adult and children's rights guides.",
    descriptionKo:
      "레나에이전시의 최신 성인·아동 라이츠 가이드를 열어 보세요.",
  },
  "/newsletter": {
    titleEn: "Newsletter · LENA Agency",
    titleKo: "뉴스레터 · 레나에이전시",
    descriptionEn:
      "Subscribe to the LENA Agency newsletter for rights lists and publishing news.",
    descriptionKo:
      "레나에이전시 뉴스레터를 구독하고 수출 목록과 출판 소식을 받아 보세요.",
  },
  "/login": {
    titleEn: "Member login · LENA Agency",
    titleKo: "회원 로그인 · 레나에이전시",
    descriptionEn:
      "Partner login for the LENA Agency royalty reporting portal.",
    descriptionKo:
      "레나에이전시 인세보고 포털 파트너 로그인.",
  },
  "/royalties": {
    titleEn: "Royalty reporting · LENA Agency",
    titleKo: "인세보고 · 레나에이전시",
    descriptionEn:
      "Royalty reporting portal for LENA Agency publishing partners.",
    descriptionKo:
      "레나에이전시 출판 파트너를 위한 인세보고 포털.",
  },
  "/privacy": {
    titleEn: "Privacy notice · LENA Agency",
    titleKo: "개인정보 안내 · 레나에이전시",
    descriptionEn:
      "How LENA Agency uses the name, company, and email collected on newsletter and inquiry forms.",
    descriptionKo:
      "뉴스레터와 문의 신청서에서 받는 이름, 회사, 이메일 이용 안내입니다.",
  },
  "/export": {
    titleEn: "Export catalog · LENA Agency",
    titleKo: "수출 목록 · 레나에이전시",
    descriptionEn:
      "Korean titles available for overseas translation rights. Newsletter subscription is required.",
    descriptionKo:
      "해외 번역 판권 상담이 가능한 한국 도서 목록입니다. 뉴스레터 구독이 필요합니다.",
  },
};

const FALLBACK: PageCopy = {
  titleEn: "LENA Agency",
  titleKo: "레나에이전시",
  descriptionEn:
    "Seoul literary agency for translation rights, co-production, and publishing partnerships.",
  descriptionKo:
    "번역 판권, 공동제작, 출판 파트너십을 다루는 서울의 문학 에이전시.",
};

export function pageMetadataForPath(pathname: string): {
  title: string;
  description: string;
  locale: "en_US" | "ko_KR";
} {
  const korean = isKoreanPath(pathname);
  const bare = stripLocale(pathname || "/");
  const key =
    bare.startsWith("/export/") ? "/export" : bare === "" ? "/" : bare;
  const copy = PAGES[key] ?? FALLBACK;
  return {
    title: korean ? copy.titleKo : copy.titleEn,
    description: korean ? copy.descriptionKo : copy.descriptionEn,
    locale: korean ? "ko_KR" : "en_US",
  };
}
