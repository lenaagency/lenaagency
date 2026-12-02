import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { isKoreanPath, localeAlternates, SITE_ORIGIN } from "@/lib/locale-path";
import { DM_Sans, Fraunces } from "next/font/google";
import { LangProvider } from "@/context/LangContext";
import AuthSessionProvider from "@/components/AuthSessionProvider";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  weight: ["500", "600"],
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
  themeColor: "#faf8f5",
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
      className={`${dmSans.variable} ${fraunces.variable}`}
      data-scroll-behavior="smooth"
    >
      <body>
        <AuthSessionProvider>
          <LangProvider>
            <Header />
            <main>{children}</main>
            <Footer />
          </LangProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
