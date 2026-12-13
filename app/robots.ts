import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site";
import { SITEMAP_PATH } from "@/lib/sitemap";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL(SITEMAP_PATH, getSiteUrl()).href,
  };
}
