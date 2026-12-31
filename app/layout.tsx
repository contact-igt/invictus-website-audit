import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "./globals.css";

// Manrope comes as two files: everyday letters, and extended Latin with the rupee sign.
const manrope = localFont({
  src: "./fonts/Manrope-1.ttf", weight: "200 800", variable: "--f-text", display: "swap",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF,U+2000-206F,U+2190-21FF" }],
});
const manropeExtra = localFont({
  src: "./fonts/Manrope-0.ttf", weight: "200 800", variable: "--f-extra", display: "swap", preload: false, adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02FF,U+20A0-20C0" }],
});
const serif = localFont({ src: "./fonts/InstrumentSerif-Italic.ttf", weight: "400", style: "italic", variable: "--f-serif", display: "swap", adjustFontFallback: "Times New Roman" });

export const metadata: Metadata = {
  title: "Free website check | Invictus Global Tech",
  description: "Enter your website and see what customers run into. Free, in about a minute.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#003D3A" };

export default function Layout({ children }: { children: React.ReactNode }) {
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  return (
    <html lang="en-IN" className={`${manrope.variable} ${manropeExtra.variable} ${serif.variable}`}>
      <body>
        {children}
        {pixel && /^\d+$/.test(pixel) ? (
          <>
            <Script id="meta-pixel">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`}</Script>
            <noscript>
              <img height="1" width="1" style={{ display: "none" }} alt="" src={`https://www.facebook.com/tr?id=${pixel}&ev=PageView&noscript=1`} />
            </noscript>
          </>
        ) : null}
        {/* Not on the team panel, which shows customers' details. Never id="clarity": window.clarity would be this tag, and Clarity would stop. */}
        <Script id="ms-clarity">{`if(!/^\\/team(\\/|$)/.test(location.pathname))(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","100zz9uhpak");`}</Script>
      </body>
    </html>
  );
}
