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
  weight: ["400", "600", "700"],
  variable: "--font-noto-sans",
  display: "swap",
  preload: false,
});

const notoSerif = Noto_Serif_KR({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
  preload: false,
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
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "LENA Agency" }],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: ["/og.jpg"],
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
      className={`${inter.variable} ${cormorant.variable}${
        lang === "ko" ? ` ${notoSans.variable} ${notoSerif.variable}` : ""
      }`}
      data-scroll-behavior="smooth"
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('motion-pending');setTimeout(function(){document.documentElement.classList.remove('motion-pending');document.documentElement.classList.add('motion-safe')},2500)}}catch(e){}",
          }}
        />
      </head>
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
