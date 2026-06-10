// Build-time ingest: converts the HTTrack mirror of www.kellyberry.info into
// (1) localized static assets under public/, and (2) a per-page manifest +
// normalized body HTML that the Next.js catch-all route renders.
//
// Run:  node scripts/ingest.mjs
//
// Idempotent: safe to re-run; it clears generated/ and re-copies assets.

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import posix from "node:path/posix";
import { load } from "cheerio";

// ----------------------------------------------------------------------------
// Paths
// ----------------------------------------------------------------------------
const PROJECT = process.cwd();
const MIRROR = path.resolve(
  PROJECT,
  "..",
  "seo-content-surge-nextjs",
  "www.seocontentsurge.com"
);
const MIRROR_ROOT = path.resolve(PROJECT, "..", "seo-content-surge-nextjs"); // where asset host folders live
const PUBLIC = path.join(PROJECT, "public");
const GEN = path.join(PROJECT, "generated");
const GEN_PAGES = path.join(GEN, "pages");

// ----------------------------------------------------------------------------
// Host classification
// ----------------------------------------------------------------------------
// Localized static assets — copied into public/, referenced as root-absolute.
const ASSET_HOSTS = new Set([
  "cdn.prod.website-files.com",
  "assets-global.website-files.com",
  "d3e54v103j8qbb.cloudfront.net",
  "fonts.gstatic.com",
  "fonts.googleapis.com",
  "ajax.googleapis.com",
]);

// Live third-party services HTTrack froze locally — restored to https so they
// keep functioning (Kit forms submit, analytics fire, share widget loads).
const LIVE_HOSTS = new Set([
  "seocontentsurge.ck.page",
  "www.googletagmanager.com",
  "platform-api.sharethis.com",
  "services.google.com",
  "www.ontoplist.com",
]);

// The site's own host. In the HTTrack mirror, asset host folders are SIBLINGS
// of this folder, and pages reference them via "../host/...". So we resolve
// every link inside a virtual mirror-root space prefixed with this host.
const SITE_HOST = "www.seocontentsurge.com";

// ----------------------------------------------------------------------------
// URL helpers
// ----------------------------------------------------------------------------
function splitSuffix(u) {
  // separate ?query / #hash so we don't corrupt them during classification
  const m = u.match(/^([^?#]*)([?#].*)?$/);
  return { base: m[1], suffix: m[2] || "" };
}

// mirror path (e.g. "about.html", "content/articles/x.html") -> clean route
function toRoute(mirrorPath) {
  let p = mirrorPath.replace(/\.html$/i, "");
  if (p === "index") return "/";
  p = p.replace(/\/index$/i, "");
  return "/" + p;
}

function isExternalScheme(u) {
  return (
    /^([a-z]+:)?\/\//i.test(u) || // http://, https://, //
    /^(mailto:|tel:|data:|javascript:)/i.test(u) ||
    u.startsWith("#") ||
    u.trim() === ""
  );
}

// Encoded asset paths (host + path, no query/hash) that pages reference and
// that we must guarantee exist locally. Filled during URL rewriting; any that
// aren't already in public/ get downloaded afterward.
const requiredAssets = new Set();

// Rewrite a single href/src value. `pageDirFull` is the page's directory in the
// virtual mirror-root space, e.g. "www.kellyberry.info/content/articles".
function rewriteUrl(value, pageDirFull) {
  if (value == null) return value;

  // Absolute URLs: localize asset-host ones (Webflow puts absolute URLs in
  // srcset), leave genuine external links (social, etc.) untouched.
  const abs = value.trim().match(/^https?:\/\/([^/]+)(\/[^\s]*)?$/i);
  if (abs) {
    const host = abs[1];
    const rest = abs[2] || "";
    if (ASSET_HOSTS.has(host)) {
      requiredAssets.add((host + rest).split(/[?#]/)[0]);
      return "/" + host + rest;
    }
    return value;
  }
  if (isExternalScheme(value)) return value;

  const { base, suffix } = splitSuffix(value);
  if (!base) return value;

  // resolve in mirror-root space so "../host" reaches sibling asset folders
  const resolved = posix.normalize(posix.join(pageDirFull, base));
  const firstSeg = resolved.split("/")[0];

  if (LIVE_HOSTS.has(firstSeg)) {
    return "https://" + resolved + suffix;
  }
  if (ASSET_HOSTS.has(firstSeg)) {
    return "/" + resolved + suffix;
  }
  if (firstSeg === SITE_HOST) {
    // internal: strip the site host, then build a clean route or asset path
    const rest = resolved.slice(SITE_HOST.length + 1); // path after the host
    if (/\.html$/i.test(rest)) return toRoute(rest) + suffix;
    return "/" + rest + suffix; // a non-html internal file
  }
  // fallback: leave untouched rather than guess
  return value;
}

function rewriteSrcset(value, pageDirFull) {
  return value
    .split(",")
    .map((part) => {
      const seg = part.trim();
      if (!seg) return seg;
      const sp = seg.split(/\s+/);
      sp[0] = rewriteUrl(sp[0], pageDirFull);
      return sp.join(" ");
    })
    .join(", ");
}

// ----------------------------------------------------------------------------
// Asset copy
// ----------------------------------------------------------------------------
function copyAssets() {
  for (const host of ASSET_HOSTS) {
    const src = path.join(MIRROR_ROOT, host);
    if (!fs.existsSync(src)) {
      console.warn(`  ! asset host not found, skipping: ${host}`);
      continue;
    }
    const dest = path.join(PUBLIC, host);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.cpSync(src, dest, { recursive: true });
    console.log(`  copied ${host}`);
  }
}

// Edge case: the Webflow min.css hardcodes an absolute background image URL.
// Download it locally and rewrite the CSS so nothing depends on Webflow's CDN.
async function localizeCssAbsoluteUrls() {
  const cssFiles = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else if (e.name.endsWith(".css")) cssFiles.push(fp);
    }
  };
  for (const host of ["cdn.prod.website-files.com", "assets-global.website-files.com"]) {
    const dir = path.join(PUBLIC, host);
    if (fs.existsSync(dir)) walk(dir);
  }

  for (const cssFile of cssFiles) {
    let css = await fsp.readFile(cssFile, "utf8");
    const urls = [...css.matchAll(/url\((https:\/\/(?:cdn\.prod|assets-global)\.website-files\.com\/[^)]+)\)/g)];
    for (const m of urls) {
      const abs = m[1].replace(/^['"]|['"]$/g, "");
      const rel = abs.replace(/^https:\/\//, ""); // cdn.prod.website-files.com/...
      const localPath = path.join(PUBLIC, decodeURIComponent(rel));
      try {
        if (!fs.existsSync(localPath)) {
          const res = await fetch(abs);
          if (res.ok) {
            await fsp.mkdir(path.dirname(localPath), { recursive: true });
            await fsp.writeFile(localPath, Buffer.from(await res.arrayBuffer()));
            console.log(`  downloaded CSS asset: ${rel}`);
          } else {
            console.warn(`  ! could not fetch ${abs} (${res.status})`);
          }
        }
        css = css.replace(m[1], "/" + rel);
      } catch (e) {
        console.warn(`  ! fetch failed for ${abs}: ${e.message}`);
      }
    }
    await fsp.writeFile(cssFile, css, "utf8");
  }
}

// ----------------------------------------------------------------------------
// Page processing
// ----------------------------------------------------------------------------
function listHtmlFiles(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, e.name);
    // Skip HTTrack artifact folders where image URLs were saved as pages
    // (e.g. blog/_https_/cdn.prod.website-files.com/...).
    if (e.name === "_https_") continue;
    if (e.isDirectory()) listHtmlFiles(fp, acc);
    else if (e.name.toLowerCase().endsWith(".html")) acc.push(fp);
  }
  return acc;
}

// HTTrack writes a tiny "Page has moved" meta-refresh stub for the X/index.html
// duplicate of a real X.html page. Detect and skip these.
function isMovedStub(html) {
  return /<title>\s*Page has moved\s*<\/title>/i.test(html);
}

function safeKey(route) {
  if (route === "/") return "index";
  return route.replace(/^\//, "").replace(/\//g, "__");
}

async function processPages() {
  const files = listHtmlFiles(MIRROR);
  const manifest = [];

  for (const file of files) {
    const mirrorRel = posix.normalize(
      path.relative(MIRROR, file).split(path.sep).join("/")
    ); // e.g. "content/articles/x.html"
    const route = toRoute(mirrorRel);
    const dir = posix.dirname(mirrorRel) === "." ? "" : posix.dirname(mirrorRel);
    const pageDirFull = dir ? posix.join(SITE_HOST, dir) : SITE_HOST;

    const raw = await fsp.readFile(file, "utf8");
    if (isMovedStub(raw)) continue; // skip HTTrack redirect stub duplicates
    const $ = load(raw, { decodeEntities: false });

    // --- extract head metadata ---
    const title = $("title").first().text().trim();
    const description =
      $('meta[name="description"]').attr("content") ||
      $('meta[property="og:description"]').attr("content") ||
      "";
    const ogTitle = $('meta[property="og:title"]').attr("content") || title;
    const ogDescription =
      $('meta[property="og:description"]').attr("content") || description;
    let ogImage = $('meta[property="og:image"]').attr("content") || "";
    const ogType = $('meta[property="og:type"]').attr("content") || "website";
    const twitterCard =
      $('meta[name="twitter:card"]').attr("content") || "summary_large_image";

    // og:image -> keep absolute; if it's a Webflow CDN asset we localized,
    // rewrite to our own domain path (metadataBase makes it absolute).
    if (/^https:\/\/cdn\.prod\.website-files\.com\//i.test(ogImage)) {
      const relOg = ogImage.replace(/^https:\/\//, "");
      requiredAssets.add(relOg.split(/[?#]/)[0]);
      ogImage = "/" + relOg;
    }

    // JSON-LD blocks (kept verbatim, re-emitted for SEO)
    const jsonLd = [];
    $('script[type="application/ld+json"]').each((_, el) => {
      const t = $(el).html();
      if (t && t.trim()) jsonLd.push(t.trim());
    });

    // Webflow per-page attributes (for IX2 interaction scoping)
    const htmlEl = $("html");
    const wfPage = htmlEl.attr("data-wf-page") || "";
    const wfSite = htmlEl.attr("data-wf-site") || "";
    const wfDomain = htmlEl.attr("data-wf-domain") || "www.seocontentsurge.com";

    // --- normalize all URLs in the BODY ---
    const $body = $("body");
    $body.find("[href]").each((_, el) => {
      $(el).attr("href", rewriteUrl($(el).attr("href"), pageDirFull));
    });
    $body.find("[src]").each((_, el) => {
      $(el).attr("src", rewriteUrl($(el).attr("src"), pageDirFull));
    });
    $body.find("[srcset]").each((_, el) => {
      $(el).attr("srcset", rewriteSrcset($(el).attr("srcset"), pageDirFull));
    });
    // remove JSON-LD from body (re-injected by the page component) and
    // the GTM noscript iframe (handled globally in layout)
    $body.find('script[type="application/ld+json"]').remove();
    $body.find("noscript").each((_, el) => {
      if (($(el).html() || "").includes("googletagmanager")) $(el).remove();
    });

    const bodyHtml = $body.html() || "";

    const key = safeKey(route);
    await fsp.writeFile(path.join(GEN_PAGES, key + ".html"), bodyHtml, "utf8");

    manifest.push({
      route,
      slug: route === "/" ? [] : route.replace(/^\//, "").split("/"),
      key,
      title,
      description,
      ogTitle,
      ogDescription,
      ogImage,
      ogType,
      twitterCard,
      canonical: "https://www.seocontentsurge.com" + route,
      jsonLd,
      wfPage,
      wfSite,
      wfDomain,
    });
  }

  manifest.sort((a, b) => a.route.localeCompare(b.route));
  await fsp.writeFile(
    path.join(GEN, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  return manifest;
}

// Recreate robots.txt + sitemap.xml (HTTrack didn't capture them).
async function writeSeoFiles(manifest) {
  const base = "https://www.seocontentsurge.com";
  const urls = manifest
    .map(
      (p) =>
        `  <url><loc>${base}${p.route === "/" ? "/" : p.route}</loc></url>`
    )
    .join("\n");
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  await fsp.writeFile(path.join(PUBLIC, "sitemap.xml"), sitemap, "utf8");

  const robots = `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`;
  await fsp.writeFile(path.join(PUBLIC, "robots.txt"), robots, "utf8");
  console.log("  wrote robots.txt + sitemap.xml");
}

// Download any referenced asset that isn't already in public/ (chiefly the
// Webflow responsive srcset variants HTTrack never fetched). Encoded paths in,
// decoded filesystem paths out.
async function downloadMissingAssets() {
  const paths = [...requiredAssets];
  let downloaded = 0;
  let missing = 0;
  const CONCURRENCY = 12;

  async function handle(encodedPath) {
    const decoded = decodeURIComponent(encodedPath);
    const localPath = path.join(PUBLIC, decoded);
    if (fs.existsSync(localPath)) return;
    const url = "https://" + encodedPath;
    try {
      const res = await fetch(url);
      if (!res.ok) {
        missing++;
        if (missing <= 10) console.warn(`  ! ${res.status} ${encodedPath}`);
        return;
      }
      await fsp.mkdir(path.dirname(localPath), { recursive: true });
      await fsp.writeFile(localPath, Buffer.from(await res.arrayBuffer()));
      downloaded++;
    } catch (e) {
      missing++;
      if (missing <= 10) console.warn(`  ! fetch failed ${encodedPath}: ${e.message}`);
    }
  }

  for (let i = 0; i < paths.length; i += CONCURRENCY) {
    await Promise.all(paths.slice(i, i + CONCURRENCY).map(handle));
  }
  console.log(
    `  assets referenced: ${paths.length}, downloaded missing: ${downloaded}, failed: ${missing}`
  );
}

// ----------------------------------------------------------------------------
// Main
// ----------------------------------------------------------------------------
async function main() {
  if (!fs.existsSync(MIRROR)) {
    throw new Error(`Mirror not found at ${MIRROR}`);
  }
  console.log("Ingest: kellyberry.info HTTrack mirror -> Next.js");

  fs.rmSync(GEN, { recursive: true, force: true });
  fs.mkdirSync(GEN_PAGES, { recursive: true });
  fs.mkdirSync(PUBLIC, { recursive: true });

  console.log("1/3 copying static assets...");
  copyAssets();

  console.log("2/3 localizing absolute CSS url() assets...");
  await localizeCssAbsoluteUrls();

  console.log("3/4 processing HTML pages...");
  const manifest = await processPages();

  console.log("4/4 downloading missing referenced assets...");
  await downloadMissingAssets();

  await writeSeoFiles(manifest);

  console.log(`Done. ${manifest.length} pages -> generated/manifest.json`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
