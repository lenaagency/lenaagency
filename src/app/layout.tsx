import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { isKoreanPath, localeAlternates, SITE_ORIGIN } from "@/lib/locale-path";
import {
  Cormorant_Garamond,
  Inter,
  Noto_Sans_KR,
  Noto_Serif_KR,
} from "next/font/google";
import { LangProvider } from "@/context/LangContext";
import AuthSessionProvider from "@/components/AuthSessionProvider";
import RoyaltyWarmup from "@/components/RoyaltyWarmup";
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
  return {
    metadataBase: new URL(SITE_ORIGIN),
    title: {
      default: "LENA Agency · 레나에이전시",
      template: "%s · LENA Agency",
    },
    description:
      "레나에이전시 / LENA Agency — 국경을 넘는 파트너십. 탁월한 아이디어를 세계에 전합니다.",
    alternates: localeAlternates(pathname),
    openGraph: {
      title: "LENA Agency · 레나에이전시",
      description: "Partnerships beyond borders. Outstanding ideas to the world.",
      type: "website",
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
          <RoyaltyWarmup />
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
