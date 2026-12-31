// What a page says about itself to whoever only reads its HTML: a search engine, and an app that shows a link to it. A person who opens the page
// sees nothing of that. Each of these is an element of its own, and all of them stand in the head.
import { REST, valueOf } from "#node/again";
import type { Environment } from "#node/found";
import { HEAD_ENDS, placeOf, withLast } from "#node/html";
import type { OnePage } from "#node/ways";
import { lacksWord, openIn } from "#web/pages/address";

/** Where the finished app stands, such as "https://example.com". Whoever shows a link to a page elsewhere needs whole addresses. */
export function siteIn(environment: Environment): {
  readonly site: string | undefined;
  readonly doubt: string | undefined;
} {
  const says = (environment["PUBLIC_SITE"] ?? environment["NEXT_PUBLIC_SITE"])?.trim();
  if (!says) {
    return { site: undefined, doubt: undefined };
  }
  const { protocol = "", origin = "", href = "" } = URL.canParse(says) ? new URL(says) : {};
  if (/^https?:$/.test(protocol) && href === `${origin}/`) {
    return { site: origin, doubt: undefined };
  }
  const doubt =
    "PUBLIC_SITE needs https:// or http:// and the name of the site alone, such as https://example.com";
  return { site: undefined, doubt };
}

type Told = Pick<OnePage, "path" | "title" | "about">;
const clean = (words: string): string =>
  words
    .replaceAll(/\s+/g, " ")
    .trim()
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
const isWhole = (address: string): boolean => /^https?:\/\//i.test(address);
/** The address of a picture, as somebody asks for it who has never seen this site. */
const pictureOf = ({ about }: Told, site: string | undefined): string | undefined => {
  const { picture = "" } = about ?? {};
  if (picture === "" || isWhole(picture)) {
    return picture || undefined;
  }
  return site && URL.canParse(picture, site) ? new URL(picture, site).href : undefined;
};
/** The same in the words of schema.org. No text in there can end the element that it stands in, nor begin a remark. */
function factsOf({ about }: Told): readonly string[] {
  const { is } = about ?? {};
  if (is === undefined) {
    return [];
  }
  const all = Array.isArray(is) ? { "@graph": is } : is;
  const json = JSON.stringify({ "@context": "https://schema.org", ...all });
  return [`<script type="application/ld+json">${json.replaceAll("<", "\\u003c")}</script>`];
}
/**
 * Without whatever still has the name of a word of its address in it: "All about dish [id]" is what somebody would read below a link to dish 7.
 */
function known({ path, title, about }: Told): Told {
  const isKnown = (said: unknown): boolean =>
    path === undefined || said === undefined || !lacksWord(JSON.stringify(said), path);
  return {
    path,
    title: isKnown(title) ? title : undefined,
    about: about && Object.fromEntries(Object.entries(about).filter(([, said]) => isKnown(said))),
  };
}
/** All that stands in the head of this page for that. */
export function aboutIn(told: Told, site: string | undefined): readonly string[] {
  const page = known(told);
  const { path, title, about } = page;
  const { says, isPrivate = false } = about ?? {};
  const said = (kind: "name" | "property", name: string, words: string | undefined): string[] =>
    words ? [`<meta ${kind}="${name}" content="${clean(words)}" />`] : [];
  // Where there can be anything in an address, this HTML stands at many of them. So it can't say at which one.
  const isOne = path !== undefined && openIn(path).length === 0;
  const address = site && isOne && !isPrivate ? new URL(path, site).href : undefined;
  const picture = pictureOf(page, site);
  const isShown = !isPrivate && (says || picture);
  return [
    ...said("name", "robots", isPrivate ? "noindex" : undefined),
    ...said("name", "description", says),
    ...(address ? [`<link rel="canonical" href="${clean(address)}" />`] : []),
    ...(isShown
      ? [
          ...said("property", "og:title", title),
          ...said("property", "og:description", says),
          ...said("property", "og:url", address),
          ...said("property", "og:image", picture),
          ...said("name", "twitter:card", picture && "summary_large_image"),
        ]
      : []),
    ...factsOf(page),
  ];
}
/** What such an element is for: "description", "og:image" or "canonical". A script is for nothing of that. */
const forWhat = (element: string): string | undefined =>
  ["name", "property", "rel"].map((name) => valueOf(name, element)).find(Boolean);
/**
 * The HTML with all of that at the end of its head. In one of the app's own, somebody can have written the same for all pages. What a page
 * says itself takes the place of that.
 */
export function withAbout(html: string, about: readonly string[]): string {
  const said = new Set(about.map((element) => forWhat(element)?.toLowerCase()));
  const ends = placeOf(html, HEAD_ENDS);
  const others = new RegExp(`<!--[\\s\\S]*?-->|<(?:meta|link)\\b${REST}>`, "gi");
  const all = html.replace(others, (element, at: number) => {
    const what = ends < 0 || at < ends ? forWhat(element)?.toLowerCase() : undefined;
    return what !== undefined && said.has(what) && !element.startsWith("<!--") ? "" : element;
  });
  return withLast(all, about.map((element) => `  ${element}\n  `).join(""));
}
/** One line for all pages whose picture nobody could show, because nothing says where the app stands. */
export function unpicturedIn(
  pages: readonly OnePage[],
  site: string | undefined,
): readonly string[] {
  const all = pages.filter((page) => {
    const { picture, isPrivate } = known(page).about ?? {};
    return picture && !isPrivate && !isWhole(picture);
  });
  const paths = all.map(({ path = "nowhere" }) => path).join(", ");
  return site !== undefined || all.length === 0
    ? []
    : [
        `PUBLIC_SITE isn't set, such as PUBLIC_SITE=https://example.com. So the HTML of ${paths} has no preview picture`,
      ];
}
