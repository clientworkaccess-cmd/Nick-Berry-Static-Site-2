import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

// Webflow site id for seocontentsurge.com
const SITE = "6505d0c2613547173743c2e0";
const WEBFLOW_CSS = `/cdn.prod.website-files.com/${SITE}/css/seocontentsurge.webflow.shared.c1fe07801.min.css`;
const FAVICON = `/cdn.prod.website-files.com/${SITE}/65171434d0b145049cbb115c_SEO%20Content%20Surge%20Symbol%20Favicon.png`;
const APPLE_ICON = `/cdn.prod.website-files.com/${SITE}/6517148525b487cb64ff1266_SEO%20Content%20Surge%20Symbol%20web%20icon.png`;

export const metadata: Metadata = {
  metadataBase: new URL("https://www.seocontentsurge.com"),
  icons: { icon: FAVICON, apple: APPLE_ICON },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        {/* Original Webflow stylesheet — the single source of all styling */}
        <link rel="stylesheet" href={WEBFLOW_CSS} type="text/css" />

        {/* Webflow adds w-mod-js / w-mod-touch to <html> for CSS hooks */}
        <Script id="wf-mod" strategy="beforeInteractive">
          {`!function(o,c){var n=c.documentElement,t=" w-mod-";n.className+=t+"js",("ontouchstart"in o||o.DocumentTouch&&c instanceof DocumentTouch)&&(n.className+=t+"touch")}(window,document);`}
        </Script>

        {/* Google Fonts via the same WebFont loader the original site used */}
        <Script id="wf-fonts" strategy="beforeInteractive">
          {`(function(){var wf=document.createElement('script');wf.src='/ajax.googleapis.com/ajax/libs/webfont/1.6.26/webfont.js';wf.async=false;wf.onload=function(){WebFont.load({google:{families:["Montserrat:100,100italic,200,200italic,300,300italic,400,400italic,500,500italic,600,600italic,700,700italic,800,800italic,900,900italic","Lato:100,100italic,300,300italic,400,400italic,700,700italic,900,900italic","Tenor Sans:regular","Source Serif Pro:regular,700","Libre Franklin:regular,600"]}});};document.head.appendChild(wf);})();`}
        </Script>
      </head>
      <body>
        {children}

        {/* Google Tag Manager (live) */}
        <Script id="gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-KP9CHGVV');`}
        </Script>
        <Script
          id="ga"
          src="https://www.googletagmanager.com/gtag/js?id=G-HH6P0HQPMY"
          strategy="afterInteractive"
        />
        <Script id="ga-init" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-HH6P0HQPMY');`}
        </Script>

        {/* ShareThis (live) */}
        <Script
          id="sharethis"
          src="https://platform-api.sharethis.com/js/sharethis.js#property=65ac979292c73d001906c896&product=sop"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
