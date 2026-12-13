import type { Language } from "@prisma/client";
import { GRAMMAR_GUIDES, type GrammarGuide } from "@/lib/grammar/guides";
import { buildLemmaHref } from "@/lib/routes";
import { validateLemmaSlug } from "@/lib/search/validation";

export const SITEMAP_PATH = "/sitemap.xml";
export const LEMMAS_PER_SITEMAP = 2_000;

const MAX_SITEMAP_PAGES = 50_000;
const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>';
const SITEMAP_NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";

type SitemapLemma = {
  language: Language;
  slug: string;
};

export function getSitemapPageCount(lemmaCount: number) {
  const pageCount = Math.max(1, Math.ceil(lemmaCount / LEMMAS_PER_SITEMAP));
  if (pageCount > MAX_SITEMAP_PAGES) {
    throw new Error("Sitemap index exceeds the 50,000 sitemap limit.");
  }
  return pageCount;
}

export function parseSitemapPage(value: string) {
  const page = Number(value);
  if (!Number.isInteger(page) || page < 1 || page > MAX_SITEMAP_PAGES) {
    return null;
  }
  return String(page) === value ? page : null;
}

export function buildSitemapIndex(siteUrl: URL, pageCount: number) {
  const locations = Array.from({ length: pageCount }, (_, index) => {
    return new URL(`${SITEMAP_PATH}?page=${index + 1}`, siteUrl);
  });
  return buildSitemapXml("sitemapindex", "sitemap", locations);
}

export function buildSitemapPage(
  siteUrl: URL,
  page: number,
  lemmas: readonly SitemapLemma[],
  guides: readonly Pick<GrammarGuide, "path" | "status">[] = GRAMMAR_GUIDES,
) {
  const locations: URL[] = [];

  if (page === 1) {
    locations.push(new URL("/", siteUrl));
    for (const guide of guides) {
      if (guide.status === "published") {
        locations.push(new URL(guide.path, siteUrl));
      }
    }
  }

  for (const lemma of lemmas) {
    const slug = validateLemmaSlug(lemma.slug);
    // URL parsing collapses dot segments before the entry route can handle them.
    if (slug === lemma.slug && slug !== "." && slug !== "..") {
      locations.push(new URL(buildLemmaHref(lemma), siteUrl));
    }
  }

  return locations.length > 0 ? buildSitemapXml("urlset", "url", locations) : null;
}

function buildSitemapXml(
  root: "sitemapindex" | "urlset",
  item: "sitemap" | "url",
  locations: readonly URL[],
) {
  const entries = locations.map((url) => {
    return `  <${item}><loc>${escapeXml(url.href)}</loc></${item}>`;
  });

  return [
    XML_DECLARATION,
    `<${root} xmlns="${SITEMAP_NAMESPACE}">`,
    ...entries,
    `</${root}>`,
    "",
  ].join("\n");
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
