import { unstable_cache } from "next/cache";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSiteUrl } from "@/lib/site";
import {
  buildSitemapIndex,
  buildSitemapPage,
  getSitemapPageCount,
  LEMMAS_PER_SITEMAP,
  parseSitemapPage,
} from "@/lib/sitemap";

export const dynamic = "force-dynamic";

const CACHE_SECONDS = 3_600;

const getLemmaCount = unstable_cache(
  () => prisma.lemma.count(),
  ["sitemap-lemma-count"],
  { revalidate: CACHE_SECONDS },
);

const getLemmaPage = unstable_cache(
  (page: number) => prisma.lemma.findMany({
    select: { language: true, slug: true },
    orderBy: { id: "asc" },
    skip: (page - 1) * LEMMAS_PER_SITEMAP,
    take: LEMMAS_PER_SITEMAP,
  }),
  ["sitemap-lemma-page"],
  { revalidate: CACHE_SECONDS },
);

export async function GET(request: NextRequest) {
  const requestedPages = request.nextUrl.searchParams.getAll("page");
  const siteUrl = getSiteUrl();

  if (requestedPages.length === 0) {
    const pageCount = getSitemapPageCount(await getLemmaCount());
    return xmlResponse(buildSitemapIndex(siteUrl, pageCount));
  }

  const page = requestedPages.length === 1
    ? parseSitemapPage(requestedPages[0])
    : null;
  if (page === null || page > getSitemapPageCount(await getLemmaCount())) {
    return new Response("Sitemap page not found.", { status: 404 });
  }

  const xml = buildSitemapPage(siteUrl, page, await getLemmaPage(page));
  return xml
    ? xmlResponse(xml)
    : new Response("Sitemap page not found.", { status: 404 });
}

function xmlResponse(xml: string) {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": `public, max-age=0, s-maxage=${CACHE_SECONDS}`,
    },
  });
}
