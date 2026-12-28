import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = { title: "VIP English", description: "IELTS mashqlari va uyga vazifalar", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// Sahifa chizilishidan oldin ishlaydi: tungi rejimda ekran oqarib ketmaydi. Sozlamani lib/client.ts yozadi, avto bo'lsa Telegram manzilda bergan fon rangiga qaraladi.
const LOOK = `(function(){var d=document.documentElement,p={},c,dark;
try{p=JSON.parse(localStorage.getItem("vip-prefs"))||{}}catch(e){}
if(p.lang==="en")d.lang="en";
if(p.theme==="dark"||p.theme==="light")dark=p.theme==="dark";
else{try{c=JSON.parse(new URLSearchParams(location.hash.slice(1)).get("tgWebAppThemeParams")).bg_color}catch(e){}
if(c){c=parseInt(c.slice(1),16);var r=c>>16,g=c>>8&255,b=c&255;dark=Math.sqrt(.299*r*r+.587*g*g+.114*b*b)<120}
else dark=matchMedia("(prefers-color-scheme: dark)").matches}
d.dataset.theme=dark?"dark":"light"})()`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: LOOK }} /></head>
      <body>
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
