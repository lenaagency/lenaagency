"use client";

import { useLang } from "@/context/LangContext";
import { normalizeCoverUrl } from "@/lib/cover-url";
import type { ImportHighlight } from "@/lib/types";

type Props = {
  books: ImportHighlight[];
};

/**
 * Mockup order, left → center → right:
 * Don't Believe Everything You Think · 모든 삶은 흐른다 · A Cloud a Day
 */
const SHOWCASE_IDS = [
  "best-03-don-t-believe-everything-you",
  "best-01-petite-philosophie-de-la-mer",
  "best-10-a-cloud-a-day",
] as const;

const SLOT_CLASS = ["book-left", "book-center", "book-right"] as const;

export function HeroBestsellers({ books }: Props) {
  const { t } = useLang();

  const items = SHOWCASE_IDS.flatMap((id, index) => {
    const book = books.find((b) => b.id === id);
    const cover = normalizeCoverUrl(book?.cover);
    if (!book || !cover) return [];
    return [{ book, cover, index }];
  });

  if (!items.length) return null;

  return (
    <aside
      className="archive-frame"
      aria-label={t("Featured editions", "대표 도서")}
    >
      <p className="archive-kicker">
        {t("CURATED ARCHIVE · SEOUL ↔ WORLD", "큐레이티드 아카이브 · 서울 ↔ 세계")}
      </p>
      <div className="archive-stage">
        {items.map(({ book, cover, index }) => {
          const title = t(book.title, book.titleKo);
          return (
            <article
              key={book.id}
              className={`book ${SLOT_CLASS[index] ?? ""}`}
              title={title}
            >
              <span className="book-spine" aria-hidden="true" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="book-cover-img"
                src={cover}
                alt={title}
                loading={index === 1 ? "eager" : "lazy"}
                decoding="async"
              />
            </article>
          );
        })}
      </div>
      <div className="archive-caption">
        <span>
          {t(
            "Featured Korean & International Editions",
            "한국 및 해외 대표 출간작"
          )}
        </span>
        <span>Frankfurt · London · Bologna · Seoul</span>
      </div>
    </aside>
  );
}
