import fs from "node:fs";
import path from "node:path";

export interface PageMeta {
  route: string;
  slug: string[];
  key: string;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogType: string;
  twitterCard: string;
  canonical: string;
  jsonLd: string[];
  wfPage: string;
  wfSite: string;
  wfDomain: string;
}

const GEN = path.join(process.cwd(), "generated");

let cache: PageMeta[] | null = null;

export function getAllPages(): PageMeta[] {
  if (!cache) {
    const raw = fs.readFileSync(path.join(GEN, "manifest.json"), "utf8");
    cache = JSON.parse(raw) as PageMeta[];
  }
  return cache;
}

/** Match a route by its slug segments (undefined/[] = homepage). */
export function getPageBySlug(slug: string[] | undefined): PageMeta | undefined {
  const route = !slug || slug.length === 0 ? "/" : "/" + slug.join("/");
  return getAllPages().find((p) => p.route === route);
}

/** The normalized <body> inner HTML for a page. */
export function getPageBody(key: string): string {
  return fs.readFileSync(path.join(GEN, "pages", `${key}.html`), "utf8");
}
