import { asset } from "@/lib/asset";
import { APP_DESCRIPTION, APP_NAME, SITE_URL } from "@/branding";
import { Head, Html, Main, NextScript } from "next/document";

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href={asset("apple-touch-icon.png")}
        />
        <link rel="icon" type="image/svg+xml" href={asset("favicon.svg")} />
        <link rel="icon" type="image/x-icon" href={asset("favicon.ico")} />
        <link
          rel="icon"
          type="image/png"
          sizes="32x32"
          href={asset("favicon-32x32.png")}
        />
        <link
          rel="icon"
          type="image/png"
          sizes="16x16"
          href={asset("favicon-16x16.png")}
        />
        <link rel="manifest" href={asset("site.webmanifest")} />
        <meta name="description" content={APP_DESCRIPTION} />
        <meta property="og:title" content={APP_NAME} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={APP_NAME} />
        <meta property="og:description" content={APP_DESCRIPTION} />
        <meta property="og:image" content={`${SITE_URL}/social-preview.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={`${SITE_URL}/social-preview.png`} />
        <meta name="twitter:title" content={APP_NAME} />
        <meta name="twitter:description" content={APP_DESCRIPTION} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
