export const SITE_NAME = "PortDict.com";
export const SITE_DESCRIPTOR = "Portuguese-English Dictionary";

export function getSiteUrl() {
  return new URL(
    process.env.SITE_URL ??
      process.env.NEXT_PUBLIC_SITE_URL ??
      "http://localhost:3000",
  );
}

export function buildSiteTitle(pageTitle?: string) {
  return pageTitle
    ? `${pageTitle} | ${SITE_NAME}`
    : `${SITE_NAME} | ${SITE_DESCRIPTOR}`;
}
