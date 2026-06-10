import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAllPages, getPageBySlug, getPageBody } from "@/lib/pages";
import PageBody from "@/app/components/PageBody";

// Static export: only render the routes we generated, nothing on-demand.
export const dynamicParams = false;

export function generateStaticParams() {
  // slug is the optional catch-all; homepage is { slug: [] }
  return getAllPages().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getPageBySlug(slug);
  if (!page) return {};

  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.canonical },
    openGraph: {
      title: page.ogTitle,
      description: page.ogDescription,
      url: page.canonical,
      type: page.ogType === "website" ? "website" : "article",
      images: page.ogImage ? [{ url: page.ogImage }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: page.ogTitle,
      description: page.ogDescription,
      images: page.ogImage ? [page.ogImage] : undefined,
    },
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  const page = getPageBySlug(slug);
  if (!page) notFound();

  const html = getPageBody(page.key);

  return (
    <>
      {/* JSON-LD structured data, re-emitted verbatim for SEO */}
      {page.jsonLd.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: block }}
        />
      ))}
      <PageBody
        html={html}
        wfPage={page.wfPage}
        wfSite={page.wfSite}
        wfDomain={page.wfDomain}
      />
    </>
  );
}
