"use client";

import NextLink from "next/link";
import { forwardRef, type ComponentProps } from "react";
import { useLang } from "@/context/LangContext";
import { localizeHref } from "@/lib/locale-path";

type Props = ComponentProps<typeof NextLink>;

/** Next link that keeps Korean visitors under /kr. English stays unprefixed. */
const LocaleLink = forwardRef<HTMLAnchorElement, Props>(function LocaleLink(
  { href, ...props },
  ref
) {
  const { lang } = useLang();
  const localized = typeof href === "string" ? localizeHref(href, lang) : href;
  return <NextLink ref={ref} href={localized} {...props} />;
});

export default LocaleLink;
