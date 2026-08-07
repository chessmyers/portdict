export const SITE_NAME = "PortDict.com";
export const SITE_DESCRIPTOR = "English–Portuguese Dictionary";

export function buildSiteTitle(pageTitle?: string) {
  return pageTitle
    ? `${pageTitle} | ${SITE_NAME}`
    : `${SITE_NAME} | ${SITE_DESCRIPTOR}`;
}
