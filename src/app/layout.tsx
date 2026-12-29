import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { isKoreanPath, localeAlternates, SITE_ORIGIN } from "@/lib/locale-path";
import { pageMetadataForPath } from "@/lib/page-metadata";
import {
  Cormorant_Garamond,
  Inter,
  Noto_Sans_KR,
  Noto_Serif_KR,
} from "next/font/google";
import { LangProvider } from "@/context/LangContext";
import AuthSessionProvider from "@/components/AuthSessionProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const notoSans = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans",
  display: "swap",
});

const notoSerif = Noto_Serif_KR({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const pathname = (await headers()).get("x-lena-path") || "/";
  const page = pageMetadataForPath(pathname);
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: page.title,
    description: page.description,
    alternates: localeAlternates(pathname),
    openGraph: {
      title: page.title,
      description: page.description,
      type: "website",
      locale: page.locale,
      url: localeAlternates(pathname).canonical,
      siteName: "LENA Agency",
    },
    twitter: {
      card: "summary",
      title: page.title,
      description: page.description,
    },
    appleWebApp: {
      capable: true,
      title: "LENA Agency",
      statusBarStyle: "default",
    },
  };
}

/** Explicit mobile viewport (safe-area friendly) */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f7",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = (await headers()).get("x-lena-path") || "/";
  const lang = isKoreanPath(pathname) ? "ko" : "en";
  return (
    <html
      lang={lang}
      className={`${inter.variable} ${cormorant.variable} ${notoSans.variable} ${notoSerif.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>
        <AuthSessionProvider>
          <LangProvider>
            <a className="skip-link" href="#main">
              {lang === "ko" ? "본문으로 건너뛰기" : "Skip to content"}
            </a>
            <Header />
            <main id="main">{children}</main>
            <Footer />
          </LangProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
