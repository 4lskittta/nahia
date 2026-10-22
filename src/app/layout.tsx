import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { getDictionary } from "@/lib/i18n";

// Inter ships a Cyrillic subset, so Mongolian Cyrillic renders correctly.
const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const t = getDictionary();

export const metadata: Metadata = {
  title: t.common.appName,
  description: t.landing.tagline,
  // iOS ignores the manifest; these make "Add to Home Screen" work well there.
  appleWebApp: {
    capable: true,
    title: t.common.appName,
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

// Mobile-first, but never at the cost of zooming: grandparents do pickup and
// read this app too. maximumScale: 1 made the whole UI un-pinchable, which is
// an accessibility failure, not a native-app feel.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f97316",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // lang="mn" — the app is Mongolian-first from day one.
  return (
    <html lang="mn" className={`${inter.variable} h-full`}>
      <body className="min-h-full bg-stone-50 text-stone-900 antialiased">
        {children}
      </body>
    </html>
  );
}
