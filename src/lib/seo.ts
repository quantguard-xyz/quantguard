import type { Metadata } from "next";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { NEUTRAL_DESCRIPTION } from "@/lib/statusCopy";

/** Share image version: sha256 prefix of src/app/opengraph-image.jpg (bump when the file changes). */
export const OG_V = "93cb5830";
export const OG_ALT = `${BRAND.name}: does this host speak post-quantum TLS? Live checks of X25519MLKEM768 and the QguardLedger contract for board rounds on Robinhood Chain.`;

export const HOME_TITLE = `${BRAND.name} | Post-quantum TLS checks for Robinhood Chain hosts`;
/**
 * Static default (root layout, JSON-LD): worded to be true before and after the first round. The home page and /board
 * replace it with the state-dependent description from lib/statusCopy.ts.
 */
export const HOME_DESCRIPTION = NEUTRAL_DESCRIPTION;

export function pageMeta({ path, title, description, noindex = false }: { path: string; title: string; description: string; noindex?: boolean }): Metadata {
  const url = `${BRAND.url}${path === "/" ? "" : path}`;
  const images = [{ url: `/opengraph-image.jpg?v=${OG_V}`, width: 1200, height: 630, alt: OG_ALT }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: BRAND.name, title, description, locale: "en_US", images },
    twitter: {
      card: "summary_large_image",
      ...(BRAND.hasX ? { site: BRAND.xHandle, creator: BRAND.xHandle } : {}),
      title,
      description,
      images: [{ url: `/twitter-image.jpg?v=${OG_V}`, alt: OG_ALT }],
    },
    robots: noindex ? { index: false, follow: true } : undefined,
  };
}

export const siteLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: BRAND.name,
  url: BRAND.url,
  description: HOME_DESCRIPTION,
  ...(BRAND.hasX || hasGithub ? { sameAs: [...(BRAND.hasX ? [BRAND.x] : []), ...(hasGithub ? [BRAND.github] : [])] } : {}),
  about: { "@type": "Thing", name: `Post-quantum TLS checks of ${CHAIN.name} hosts` },
};

export function faqLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
  };
}

/** JSON-LD as an inline script body; "<" escaped so text can never close the tag. */
export const ldJson = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, "\\u003c") });
