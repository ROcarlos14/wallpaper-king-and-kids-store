import type { Metadata, Viewport } from "next";
import "./globals.css";

const BRAND_FAVICON_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 38 38"><rect x="3" y="3" width="14" height="14" rx="3.5" fill="#0F172A"/><rect x="21" y="3" width="14" height="14" rx="3.5" fill="#00AAFF"/><rect x="3" y="21" width="14" height="14" rx="3.5" fill="#0284C7"/><path d="M21 24.5C21 22.57 22.57 21 24.5 21H35V31.5C35 33.43 33.43 35 31.5 35H21V24.5Z" fill="#0F172A"/><path d="M29 21H35V27L29 21Z" fill="#38BDF8"/></svg>'
  );

const APP_BASE_URL = (() => {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
})();

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE_URL),
  title: "Wallpaper King and Kids Store — Wallpapers, Bikes & Baby Gear in Uganda",
  description:
    "Shop 3D luxury wallpapers, kids' cartoon wallpapers, peel-and-stick panels, artificial turf, kids' bicycles, baby clothing, highchairs, and custom gift boxes at French Plaza, Kampala. Fast Kampala delivery & upcountry dispatch.",
  openGraph: {
    title: "Wallpaper King and Kids Store — French Plaza, Kampala",
    description:
      "3D luxury wallpapers, kids' cartoon wallpapers, peel-and-stick panels, artificial turf, kids' bicycles, baby gear & custom gift boxes in Uganda.",
    siteName: "Wallpaper King and Kids Store",
    locale: "en_UG",
    type: "website",
  },
  icons: {
    icon: [{ url: BRAND_FAVICON_DATA_URI, type: "image/svg+xml" }],
    shortcut: [BRAND_FAVICON_DATA_URI],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F172A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-white text-[#292929]">
        {children}
      </body>
    </html>
  );
}
