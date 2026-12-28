import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = { title: "VIP English", description: "IELTS mashqlari va uyga vazifalar", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" suppressHydrationWarning>
      <body>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
