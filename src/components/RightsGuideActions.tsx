"use client";

import { useLang } from "@/context/LangContext";
import { RIGHTS_GUIDES } from "@/lib/rights-guides";

type Guide = (typeof RIGHTS_GUIDES)[number];

export function RightsGuideActions({
  guide,
  compact = false,
}: {
  guide: Guide;
  compact?: boolean;
}) {
  const { t } = useLang();
  const title = t(guide.titleEn, guide.titleKo);

  return (
    <div className={compact ? "guide-actions guide-actions-compact" : "guide-actions"}>
      <a
        className={compact ? "guide-action" : "btn btn-primary"}
        href={guide.href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("View", "보기")}
        <span className="sr-only"> {title}</span>
      </a>
      <a
        className={compact ? "guide-action" : "btn btn-outline"}
        href={guide.href}
        download={guide.downloadName}
      >
        {t("Download", "다운로드")}
        <span className="sr-only"> {title}</span>
      </a>
    </div>
  );
}
