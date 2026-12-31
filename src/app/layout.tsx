import type { Metadata } from "next";
import LayoutWrapper from "./components/layout/LayoutWrapper";
import SkipLink from "./components/layout/SkipLink";
import { Montserrat, Poppins } from "next/font/google";
import "./globals.css";
import "../styles/blog/api-content.css";
import { ENV_CONFIG } from "@/config/envConfig";
import { cn } from "@/lib/utils";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300"],
  display: "swap",
  preload: true,
});

// Button text only (font-button), as on newtownspares.com
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
  variable: "--font-montserrat",
});

export const metadata: Metadata = {
  metadataBase: new URL(ENV_CONFIG.siteURL),
  // Other domains and private pages: X-Robots-Tag noindex in middleware.ts
  robots: { index: true, follow: true },
  title: {
    default: "New Town Spares",
    template: "%s | New Town Spares",
  },
  description:
    "Buy electronics, connectors, cables, and computer accessories online at New Town Spares. Quality parts at affordable prices with fast shipping.",
  keywords: [
    "New Town Spares",
    "computer accessories",
    "connectors",
    "cables",
    "electronics store",
    "buy online",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: ENV_CONFIG.siteURL,
    siteName: "New Town Spares",
    title: "New Town Spares – Quality Electronics & Accessories",
    description:
      "Discover premium connectors, cables, motherboards, and storage devices at New Town Spares.",
    images: [
      {
        url: "/navlogo.png",
        width: 1200,
        height: 630,
        alt: "New Town Spares",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "New Town Spares – Quality Electronics & Accessories",
    description:
      "Shop premium electronics, connectors, cables, and computer parts at New Town Spares.",
    images: ["/navlogo.png"],
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={cn(poppins.className, montserrat.variable, "antialiased")}>
        <SkipLink />
        <LayoutWrapper>{children}</LayoutWrapper>
      </body>
    </html>
  );
}
