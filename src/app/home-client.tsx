"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/LocaleLink";
import { LENA } from "@/lib/data";
import { useLang } from "@/context/LangContext";
import { HeroBestsellers } from "@/components/HeroBestsellers";
import { coverThumbUrl } from "@/lib/cover-thumb";
import { bookAuthors } from "@/lib/export-authors";
import { plainText } from "@/components/RichText";
import type { HomeExportTitle } from "@/lib/home-export-types";
import type { ImportHighlight } from "@/lib/types";
import BlurText from "@/components/motion/BlurText";
import FadeContent from "@/components/motion/FadeContent";
import FadeIn from "@/components/motion/FadeIn";
import { InView } from "@/components/motion/InView";
import AnimateButton from "@/components/motion/AnimateButton";

function HomeExportCard({
  book,
  delay = 0,
}: {
  book: HomeExportTitle;
  delay?: number;
}) {
  const { t, lang } = useLang();
  const titleEn = plainText(book.title);
  const titleKo = plainText(book.titleKo);
  const cover = book.cover?.startsWith("/")
    ? book.cover
    : coverThumbUrl(book.cover, 480);
  const authors = bookAuthors(book)
    .map((a) => t(a.nameEn || a.name, a.name))
    .join(" · ");
  const category =
    lang === "ko"
      ? book.categoryLabelKo || book.categoryLabel
      : book.categoryLabel;

  return (
    <FadeContent as="article" className="book-card" delay={delay} duration={0.5} y={12}>
      <Link className="cover-frame" href={`/export/${book.id}`}>
        <div className="shelf-book">
          <span className="book-spine" aria-hidden="true" />
          {cover ? (
            // Sheet covers may be local files or remote Drive / CDN URLs
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="shelf-cover-img"
              src={cover}
              alt={t(titleEn, titleKo)}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          ) : null}
        </div>
      </Link>
      {category ? <p className="tag">{category}</p> : null}
      <h3 className="book-en">
        <Link href={`/export/${book.id}`}>{titleEn}</Link>
      </h3>
      {lang === "ko" && titleKo ? <p className="book-ko">{titleKo}</p> : null}
      {authors ? <p className="book-meta">{authors}</p> : null}
      <AnimateButton>
        <Link
          className="rights-link"
          href={`/export/${book.id}`}
          title={t(
            "Newsletter subscription required",
            "뉴스레터 구독이 필요합니다"
          )}
        >
          {t("More Details", "상세 정보")}
        </Link>
      </AnimateButton>
    </FadeContent>
  );
}

function HomeCatalogCarousel({ books }: { books: HomeExportTitle[] }) {
  const { t } = useLang();
  const rowRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(books.length > 1);
  const [page, setPage] = useState(0);
  const [pageCount, setPageCount] = useState(1);

  const updateCarousel = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const maxScroll = Math.max(0, row.scrollWidth - row.clientWidth);
    setCanPrev(row.scrollLeft > 4);
    setCanNext(row.scrollLeft < maxScroll - 4);
    const card = row.querySelector<HTMLElement>(".book-card");
    const gap = Number.parseFloat(getComputedStyle(row).columnGap || "0") || 0;
    const cardStep = (card?.offsetWidth ?? row.clientWidth) + gap;
    const visible = Math.max(
      1,
      Math.round((row.clientWidth + gap) / Math.max(cardStep, 1))
    );
    const pages = Math.max(1, Math.ceil(books.length / visible));
    setPageCount(pages);
    const nextPage =
      maxScroll <= 0
        ? 0
        : Math.round(row.scrollLeft / Math.max(cardStep * visible, 1));
    setPage(Math.min(pages - 1, Math.max(0, nextPage)));
  }, [books.length]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    updateCarousel();
    row.addEventListener("scroll", updateCarousel, { passive: true });
    window.addEventListener("resize", updateCarousel);
    return () => {
      row.removeEventListener("scroll", updateCarousel);
      window.removeEventListener("resize", updateCarousel);
    };
  }, [books, updateCarousel]);

  const cardMetrics = () => {
    const row = rowRef.current;
    if (!row) return null;
    const card = row.querySelector<HTMLElement>(".book-card");
    const gap = Number.parseFloat(getComputedStyle(row).columnGap || "0") || 0;
    const cardStep = (card?.offsetWidth ?? row.clientWidth) + gap;
    const visible = Math.max(
      1,
      Math.round((row.clientWidth + gap) / Math.max(cardStep, 1))
    );
    return { row, cardStep, visible };
  };

  const scrollByPage = (direction: -1 | 1) => {
    const metrics = cardMetrics();
    if (!metrics) return;
    metrics.row.scrollBy({
      left: direction * metrics.cardStep * metrics.visible,
      behavior: "smooth",
    });
  };

  const goToPage = (index: number) => {
    const metrics = cardMetrics();
    if (!metrics) return;
    metrics.row.scrollTo({
      left: index * metrics.cardStep * metrics.visible,
      behavior: "smooth",
    });
  };

  return (
    <div className="home-book-carousel">
      <div
        className="home-book-row"
        ref={rowRef}
        tabIndex={0}
        aria-label={t("Featured export titles", "주요 수출 도서")}
      >
        {books.map((book, index) => (
          <HomeExportCard key={book.id} book={book} delay={index * 0.06} />
        ))}
      </div>
      <div className="home-book-controls">
        <button
          type="button"
          className="home-book-arrow prev"
          onClick={() => scrollByPage(-1)}
          disabled={!canPrev}
          aria-label={t("Previous books", "이전 도서")}
        >
          ‹
        </button>
        {pageCount > 1 ? (
          <>
            <p className="home-book-status" aria-live="polite">
              {page + 1} / {pageCount}
            </p>
            <div
              className="home-book-dots"
              role="tablist"
              aria-label={t("Book pages", "도서 페이지")}
            >
              {Array.from({ length: pageCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  className={`home-book-dot${index === page ? " is-active" : ""}`}
                  aria-label={t(
                    `Show books page ${index + 1}`,
                    `${index + 1}페이지 도서 보기`
                  )}
                  aria-current={index === page ? "true" : undefined}
                  onClick={() => goToPage(index)}
                />
              ))}
            </div>
          </>
        ) : null}
        <button
          type="button"
          className="home-book-arrow next"
          onClick={() => scrollByPage(1)}
          disabled={!canNext}
          aria-label={t("Next books", "다음 도서")}
        >
          ›
        </button>
      </div>
    </div>
  );
}

export default function HomeClient({ books }: { books: HomeExportTitle[] }) {
  const { t, lang } = useLang();
  const featured = books;
  const imports = LENA.importHighlights as ImportHighlight[];

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-rule" aria-hidden="true" />
              <span className="eyebrow-copy">
                {lang === "ko" ? (
                  "서울 · 문학 및 해외저작권 에이전시"
                ) : (
                  <>
                    SEOUL · LITERARY &amp;
                    <br className="eyebrow-break" />
                    FOREIGN RIGHTS AGENCY
                  </>
                )}
              </span>
            </p>
            <h1
              aria-label={t(
                "Partnerships beyond borders.",
                "국경을 넘는 파트너십."
              )}
            >
              <BlurText
                as="span"
                text={t("Partnerships", "국경을 넘는")}
                delay={80}
                stepDuration={0.3}
                animateBy="words"
              />
              <BlurText
                as="em"
                text={t("beyond borders.", "파트너십.")}
                delay={80}
                stepDuration={0.3}
                animateBy="words"
                startIndex={t("Partnerships", "국경을 넘는").split(" ").length}
              />
            </h1>
            <FadeIn className="hero-lead" delay={0.3} duration={0.5}>
              {t(
                "Bringing outstanding ideas between Korea and international publishing houses — with 25+ years of rights experience.",
                "탁월한 아이디어를 한국과 세계 출판사 사이에 전합니다. 판권 경력 25년 이상."
              )}
            </FadeIn>
            <div className="hero-actions">
              <AnimateButton>
                <Link className="btn btn-primary" href="/export">
                  {t("Explore Rights Catalog", "수출 목록 보기")}
                </Link>
              </AnimateButton>
              <AnimateButton>
                <Link className="btn btn-outline" href="/rights-guides">
                  {t("Rights Guides", "라이츠 가이드")}
                </Link>
              </AnimateButton>
              <AnimateButton>
                <Link className="btn btn-outline" href="/royalties">
                  {t("Partner Royalty Portal →", "파트너 인세 포털 →")}
                </Link>
              </AnimateButton>
            </div>
          </div>
          <HeroBestsellers books={imports} />
        </div>
      </section>

      <section className="stats" aria-label={t("Agency figures", "에이전시 지표")}>
        <div className="wrap stats-grid">
          <article className="stat">
            <p className="stat-value">
              25<span className="stat-accent">+</span>
            </p>
            <p className="stat-label">{t("Years of Rights Experience", "판권 경력")}</p>
          </article>
          <article className="stat">
            <p className="stat-value">
              1,000<span className="stat-accent">+</span>
            </p>
            <p className="stat-label">{t("Contracts Managed", "관리 계약")}</p>
            <p className="stat-note">
              {t("Cumulative rights contracts", "누적 저작권 계약 관리")}
            </p>
          </article>
          <article className="stat">
            <p className="stat-value">
              200<span className="stat-accent">+</span>
            </p>
            <p className="stat-label">{t("Publishing Partners", "출판 파트너")}</p>
            <p className="stat-note">
              {t("Domestic and overseas publishers", "국내외 파트너 출판사")}
            </p>
          </article>
          <article className="stat">
            <p className="stat-value">
              {t("Korea", "한국")} <span className="stat-accent">↔</span> {t("World", "세계")}
            </p>
            <p className="stat-label">
              {t("Trade, Illustrated & Children's", "단행본·일러스트·아동")}
            </p>
            <p className="stat-note">
              {t("Import · export · co-production · IP", "수입 · 수출 · 공동제작 · IP")}
            </p>
          </article>
        </div>
      </section>

      <section className="section section-catalog" id="catalog">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="section-kicker">
                {t("TITLES FOR FOREIGN RIGHTS", "한국 저작물 수출")}
              </p>
              <h2 className="section-title">
                {t(
                  "Selected Korean Books for Global Markets",
                  "세계 시장을 위한 한국 도서"
                )}
              </h2>
              <p className="section-lead">
                {t(
                  "Curated Korean adult and children's books available for overseas translation rights. Full details open after newsletter subscription.",
                  "해외 번역 판권 상담이 가능한 한국 성인 및 아동 도서를 소개합니다. 상세 정보는 뉴스레터 구독 후 보실 수 있습니다."
                )}
              </p>
            </div>
            <div className="section-head-links">
              <Link className="section-link" href="/rights-guides">
                {t("Rights Guides →", "라이츠 가이드 →")}
              </Link>
              <Link className="section-link" href="/export">
                {t("View Full Export Catalog →", "수출 목록 전체 보기 →")}
              </Link>
            </div>
          </div>

          {featured.length === 0 ? (
            <p className="empty-state">
              {t(
                "Export titles will appear here once the catalog is available.",
                "수출 목록이 준비되면 여기에 표시됩니다."
              )}
            </p>
          ) : (
            <HomeCatalogCarousel books={featured} />
          )}
        </div>
      </section>

      <section className="section section-about" id="about">
        <div className="wrap">
          <div className="section-head">
            <div>
              <p className="section-kicker">
                {t("WHAT WE DO", "전문 영역")}
              </p>
              <h2 className="section-title">
                {t(
                  "Full-Cycle Literary Rights Representation",
                  "전 과정 문학 저작권 에이전시"
                )}
              </h2>
            </div>
            <Link className="section-link" href="/about">
              {t("About LENA Agency →", "레나에이전시 소개 →")}
            </Link>
          </div>

          <div className="service-grid">
            <InView
              as="article"
              className="service-card"
              once
              transition={{ duration: 0.4 }}
            >
              <p className="service-num">01</p>
              <h3>{t("Korean Rights", "해외 저작물 수입")}</h3>
              <p>
                {t(
                  "Placing international titles with Korean publishers — from submission and negotiation through contracts and royalty reporting.",
                  "해외 저작물 수입 중개"
                )}
              </p>
            </InView>
            <InView
              as="article"
              className="service-card"
              once
              transition={{ duration: 0.4 }}
            >
              <p className="service-num">02</p>
              <h3>{t("Foreign Rights", "한국 저작물 수출")}</h3>
              <p>
                {t(
                  "Curating distinctive Korean authors and publishers for global translation markets across Europe, North America, and Asia.",
                  "한국 저작물 해외 수출"
                )}
              </p>
            </InView>
            <InView
              as="article"
              className="service-card"
              once
              transition={{ duration: 0.4 }}
            >
              <p className="service-num">03</p>
              <h3>{t("Co-production", "공동제작")}</h3>
              <p>
                {t(
                  "Coordinating international co-editions and shared print runs for illustrated picture books and illustrated nonfiction.",
                  "그림책·일러스트 공동제작"
                )}
              </p>
            </InView>
            <InView
              as="article"
              className="service-card"
              once
              transition={{ duration: 0.4 }}
            >
              <p className="service-num">04</p>
              <h3>{t("IP Licensing", "IP 상담")}</h3>
              <p>
                {t(
                  "Advising on book-based adaptations, audio, merchandising, and emerging licensing opportunities with long-term partner care.",
                  "2차 저작권 및 IP 확장"
                )}
              </p>
            </InView>
          </div>
        </div>
      </section>

      <section className="cta-band cta-band-home">
        <div className="wrap cta-inner">
          <div>
            <h2>
              {t(
                "Looking for a trusted partner across borders?",
                "국경을 넘는 신뢰할 수 있는 파트너를 찾으시나요?"
              )}
            </h2>
            <p>
              {t(
                "Share a title, territory, or rights question and we will reply with a clear next step.",
                "도서, 지역, 판권 문의를 남겨 주시면 다음 단계를 안내해 드립니다."
              )}
            </p>
          </div>
          <AnimateButton>
            <Link className="btn btn-primary" href="/contact">
              {t("Contact LENA Agency", "레나에이전시 문의")}
            </Link>
          </AnimateButton>
        </div>
      </section>
    </>
  );
}
