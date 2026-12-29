import type { MetadataRoute } from "next";
import { localizeHref, SITE_ORIGIN } from "@/lib/locale-path";

const STATIC_PATHS = [
  "/",
  "/about",
  "/contact",
  "/import",
  "/rights-guides",
  "/newsletter",
  "/privacy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return STATIC_PATHS.flatMap((path) => {
    const en = path === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
    const ko = `${SITE_ORIGIN}${localizeHref(path, "ko")}`;
    const languages = { en, ko, "x-default": en };
    return [
      { url: en, alternates: { languages } },
      { url: ko, alternates: { languages } },
    ];
  });
}
