"use client";

import Link from "@/components/LocaleLink";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useLang } from "@/context/LangContext";
import { localizeHref } from "@/lib/locale-path";
import { ExportCard, HeroCover } from "@/components/CoverCard";
import { InteriorPreview } from "@/components/InteriorPreview";
import { useExportTitles } from "@/hooks/useExportTitles";
import { authorHref, bookAuthors } from "@/lib/export-authors";
import { RichText, plainText } from "@/components/RichText";
import { bookCategoryIds } from "@/lib/export-categories";
import { formatPubDate } from "@/lib/pub-date";
import {
  booksShareSeries,
  seriesCatalogHref,
} from "@/lib/export-series";
import { CatalogPdfLink } from "@/components/CatalogPdfLink";
import { youtubeEmbedSrc } from "@/lib/youtube-embed";

export default function ExportDetailPage() {
  const params = useParams();
  const id = String(params.id || "");
  const { t, lang } = useLang();
  const router = useRouter();
  const { titles: exportTitles, loading } = useExportTitles();
  const book = exportTitles.find((b) => b.id === id);

  useEffect(() => {
    if (loading || book) return;
    router.replace(localizeHref("/export", lang));
  }, [loading, book, router, lang]);

  if (!book) {
    return (
      <div className="container">
        <div className="empty-state" style={{ margin: "48px 0" }}>
          {t("Loading…", "불러오는 중…")}
        </div>
      </div>
    );
  }

  const title = t(book.title, book.titleKo);
  const titlePlain = plainText(title);
  /** Up to 2 co-authors from sheet author / author2 columns */
  const authors = bookAuthors(book);
  const publisherCell = (
    lang === "ko" ? book.publisher : book.publisherEn || book.publisher || ""
  ).trim();
  const primaryCat = book.category;
  const sameSeries = exportTitles.filter(
    (b) => b.id !== book.id && booksShareSeries(book, b)
  );
  const sameCategory = exportTitles.filter((b) => {
    if (b.id === book.id) return false;
    if (sameSeries.some((s) => s.id === b.id)) return false;
    return Boolean(primaryCat) && bookCategoryIds(b).includes(primaryCat);
  });
  const related =
    sameCategory.length > 0
      ? sameCategory.slice(0, 8)
      : exportTitles
          .filter(
            (b) =>
              b.id !== book.id && !sameSeries.some((s) => s.id === b.id)
          )
          .slice(0, 8);
  const seriesHref = seriesCatalogHref(book);
  const catIds = (book.categories?.length ? book.categories : [book.category]).filter(
    Boolean
  );
  const catLabelsEn = book.categoryLabels?.length
    ? book.categoryLabels
    : [book.categoryLabel];
  const catLabelsKo = book.categoryLabelsKo?.length
    ? book.categoryLabelsKo
    : [book.categoryLabelKo];
  const categoryHref = `/export?category=${encodeURIComponent(book.category)}`;
  const publisherHref = `/export?publisher=${encodeURIComponent(book.publisher || "")}`;
  const formatText =
    book.format && book.format.length > 0 ? book.format.join(" · ") : "";
  const titleEnCell = (book.title || "").trim();
  const titleKoCell = (book.titleKo || "").trim();
  const seriesCell = (
    (lang === "ko" ? book.seriesKo : book.series) || ""
  ).trim();
  const specAuthors = ([1, 2] as const).flatMap((slot) => {
    const ko = slot === 1 ? book.author : book.author2;
    const en = slot === 1 ? book.authorEn : book.author2En;
    const label = ((lang === "ko" ? ko : en) || "").trim();
    if (!label) return [];
    const credited = authors.find((a) => a.slot === slot);
    return [{ slot, label, href: credited ? authorHref(credited) : "" }];
  });
  const hasSeries = Boolean(book.series?.trim() || book.seriesKo?.trim());
  const hasAge = Boolean(book.age?.trim());
  const hasPages = Boolean(book.pages && book.pages > 0);
  const hasBookSize = Boolean(
    book.bookSize?.trim() && catIds.includes("picturebook")
  );
  const hasSynopsis = Boolean(
    plainText(t(book.synopsis || "", book.synopsisKo || "")).trim()
  );
  const hasCoverCopy = Boolean(
    plainText(book.coverCopy).trim() || plainText(book.coverCopyKo).trim()
  );
  const videoSrc = youtubeEmbedSrc(book.videoUrl);
  const hasRightsSold = Boolean(
    plainText(book.rightsSold).trim() || plainText(book.rightsSoldKo).trim()
  );
  const hasTerritories = Boolean(
    plainText(book.territories).trim() || plainText(book.territoriesKo).trim()
  );
  const pubDateCell = formatPubDate(book.pubYear, book.pubMonth);
  const hasSpecs =
    Boolean(titleEnCell) ||
    Boolean(titleKoCell) ||
    specAuthors.length > 0 ||
    Boolean(seriesCell) ||
    Boolean(publisherCell) ||
    hasPages ||
    Boolean(formatText) ||
    Boolean(pubDateCell) ||
    hasAge ||
    hasBookSize ||
    hasTerritories;
  return (
    <div className="container">
      <div className="breadcrumb" style={{ paddingTop: 28 }}>
        <Link href="/">{t("Home", "홈")}</Link> /{" "}
        <Link href="/export">{t("For sales", "수출")}</Link> /{" "}
        {book.category ? (
          <Link href={categoryHref}>
            {t(book.categoryLabel, book.categoryLabelKo)}
          </Link>
        ) : (
          <span>{t("Titles", "도서")}</span>
        )}{" "}
        / {titlePlain}
      </div>

      <div className="detail-layout">
        <div className="detail-cover">
          <HeroCover book={book} />
          {book.previewImages && book.previewImages.length > 0 ? (
            <InteriorPreview images={book.previewImages} title={titlePlain} />
          ) : null}
          <CatalogPdfLink bookId={book.id} />
        </div>
        <div className="detail-body">
          {titlePlain ? <RichText text={title} as="h1" /> : null}
          {hasSeries && (
            <p className="detail-series">
              <Link
                className="detail-series-link"
                href={seriesHref}
                title={t("Browse series", "시리즈 목록 보기")}
              >
                {t(
                  book.series || book.seriesKo || "",
                  book.seriesKo || book.series || ""
                )}
              </Link>
            </p>
          )}
          {authors.length > 0 ? (
            <div className="byline">
              {authors.map((a, i) => (
                <span key={`author-${a.slot}-${a.slug}`}>
                  {i > 0 ? (
                    <span className="byline-author-sep">{" · "}</span>
                  ) : null}
                  <Link
                    className="inline-link"
                    href={authorHref(a)}
                    title={t("View author biography", "저자소개 보기")}
                  >
                    {t(a.nameEn || a.name, a.name)}
                  </Link>
                </span>
              ))}
            </div>
          ) : null}
          {(catIds.length > 0 || hasAge) && (
            <div className="detail-tags">
              {catIds.map((id, i) => (
                <Link
                  key={id}
                  className="tag tag-link"
                  href={`/export?category=${encodeURIComponent(id)}`}
                  title={t(
                    `Browse ${catLabelsEn[i] || id}`,
                    `${catLabelsKo[i] || id} 목록 보기`
                  )}
                >
                  {t(catLabelsEn[i] || id, catLabelsKo[i] || id)}
                </Link>
              ))}
              {hasAge ? (
                <Link
                  className="tag tag-link"
                  href={`/export?q=${encodeURIComponent(book.age)}`}
                  title={t("Search by age", "연령대로 검색")}
                >
                  {book.age}
                </Link>
              ) : null}
            </div>
          )}

          {(hasSynopsis || hasCoverCopy || videoSrc) && (
            <div className="detail-section">
              <h2>{t("Synopsis", "소개")}</h2>
              {hasCoverCopy && (
                <RichText
                  as="p"
                  className="cover-copy"
                  text={t(book.coverCopy || "", book.coverCopyKo)}
                />
              )}
              {hasSynopsis && (
                <RichText as="p" text={t(book.synopsis, book.synopsisKo)} />
              )}
              {videoSrc ? (
                <div className="detail-video">
                  <iframe
                    src={videoSrc}
                    title={t("Book trailer", "북트레일러")}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              ) : null}
            </div>
          )}

          {hasSpecs && (
            <div className="detail-section">
              <h2>{t("Specifications", "스펙")}</h2>
              <table className="spec-table">
                <tbody>
                  {titleEnCell ? (
                    <tr>
                      <th>{t("English title", "영문 제목")}</th>
                      <td>
                        <RichText text={titleEnCell} />
                      </td>
                    </tr>
                  ) : null}
                  {lang === "ko" && titleKoCell ? (
                    <tr>
                      <th>{t("Korean / original title", "한국어·원제")}</th>
                      <td>
                        <RichText text={titleKoCell} />
                      </td>
                    </tr>
                  ) : null}
                  {specAuthors.length > 0 ? (
                    <tr>
                      <th>{t("Author", "저자")}</th>
                      <td>
                        {specAuthors.map((a, i) => (
                          <span key={`spec-author-${a.slot}`}>
                            {i > 0 ? (
                              <span className="byline-author-sep">{" · "}</span>
                            ) : null}
                            {a.href ? (
                              <Link
                                className="inline-link"
                                href={a.href}
                                title={t(
                                  "View author biography",
                                  "저자소개 보기"
                                )}
                              >
                                {a.label}
                              </Link>
                            ) : (
                              a.label
                            )}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ) : null}
                  {seriesCell ? (
                    <tr>
                      <th>{t("Series", "시리즈")}</th>
                      <td>
                        <Link className="inline-link" href={seriesHref}>
                          {seriesCell}
                        </Link>
                      </td>
                    </tr>
                  ) : null}
                  {publisherCell ? (
                    <tr>
                      <th>{t("Korean publisher", "한국 출판사")}</th>
                      <td>
                        <Link className="inline-link" href={publisherHref}>
                          {publisherCell}
                        </Link>
                      </td>
                    </tr>
                  ) : null}
                  {hasPages ? (
                    <tr>
                      <th>{t("Pages", "페이지")}</th>
                      <td>{book.pages}</td>
                    </tr>
                  ) : null}
                  {formatText ? (
                    <tr>
                      <th>{t("Formats", "포맷")}</th>
                      <td>{formatText}</td>
                    </tr>
                  ) : null}
                  {pubDateCell ? (
                    <tr>
                      <th>{t("Year / Month", "출간년/월")}</th>
                      <td>{pubDateCell}</td>
                    </tr>
                  ) : null}
                  {hasAge && (
                    <tr>
                      <th>{t("Age group", "연령대")}</th>
                      <td>{book.age}</td>
                    </tr>
                  )}
                  {hasBookSize && (
                    <tr>
                      <th>{t("Book size", "도서사이즈")}</th>
                      <td>{book.bookSize}</td>
                    </tr>
                  )}
                  {hasTerritories && (
                    <tr>
                      <th>{t("Territories", "판매 지역")}</th>
                      <td>
                        {t(book.territories || "", book.territoriesKo || "")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="detail-section">
            <h2>{t("Rights Sold", "계약 언어")}</h2>
            <div className="rights-list">
              <span className={`right-pill${hasRightsSold ? "" : " closed"}`}>
                {hasRightsSold
                  ? t(book.rightsSold || "", book.rightsSoldKo)
                  : t("World rights available", "전세계 판권 가능")}
              </span>
            </div>
          </div>

          <div className="detail-cta">
            <Link className="btn btn-primary" href="/contact">
              {t("Inquire about this title", "이 타이틀 문의")}
            </Link>
            <Link className="btn btn-secondary" href="/export">
              {t("Back to list", "목록으로")}
            </Link>
          </div>
        </div>
      </div>

      {sameSeries.length > 0 ? (
        <section className="section" style={{ paddingTop: 0 }}>
          <div className="section-head">
            <h2>
              {t(
                `More in ${book.series || book.seriesKo}`,
                `${book.seriesKo || book.series} 더 보기`
              )}
            </h2>
            <Link className="btn-ghost" href={seriesHref}>
              {t("All in series", "시리즈 전체")}
            </Link>
          </div>
          <div className="scroll-row">
            {sameSeries.map((b) => (
              <ExportCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section className="section" style={{ paddingTop: sameSeries.length ? 8 : 0 }}>
          <div className="section-head">
            <h2>
              {sameCategory.length > 0
                ? t(
                    `More in ${book.categoryLabel}`,
                    `${book.categoryLabelKo} 더 보기`
                  )
                : t("More titles", "다른 도서")}
            </h2>
            {sameCategory.length > 0 ? (
              <Link className="btn-ghost" href={categoryHref}>
                {t(`All ${book.categoryLabel}`, `${book.categoryLabelKo} 전체`)}
              </Link>
            ) : null}
          </div>
          <div className="scroll-row">
            {related.map((b) => (
              <ExportCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
