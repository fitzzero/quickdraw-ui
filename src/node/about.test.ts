// What a page says about itself, in the head of its HTML. browser/first-picture.spec.ts looks whether a browser takes all of it.
import { expect, it } from "vitest";
import { aboutIn, siteIn, unpicturedIn, withAbout } from "#node/about";
import { policyFor } from "#node/again";
import { ITSELF } from "#node/finished";
import type { OnePage } from "#node/ways";

const SITE = "https://dinner.test";
const page = (path: string | undefined, about: OnePage["about"], title = "Soup"): OnePage => ({
  ...ITSELF,
  ...{ path, about, title },
});
const inHead = (one: OnePage, site?: string): string => aboutIn(one, site).join("\n");

it("a sentence stands in the head, and nothing in it can end the element", () => {
  expect(inHead(page("/soup", { says: `Hot, "thick"\n  & <b>good</b>` }))).toBe(
    `<meta name="description" content="Hot, &quot;thick&quot; &amp; &lt;b>good&lt;/b>" />
<meta property="og:title" content="Soup" />
<meta property="og:description" content="Hot, &quot;thick&quot; &amp; &lt;b>good&lt;/b>" />`,
  );
  expect(inHead(page("/soup", undefined))).toBe("");
  expect(inHead(page("/soup", {}))).toBe("");
});
it("whoever shows a link elsewhere gets whole addresses, as soon as somebody says where the app stands", () => {
  const soup = page("/soup", { says: "Hot.", picture: "/soup.png" });
  expect(inHead(soup, SITE)).toBe(`<meta name="description" content="Hot." />
<link rel="canonical" href="https://dinner.test/soup" />
<meta property="og:title" content="Soup" />
<meta property="og:description" content="Hot." />
<meta property="og:url" content="https://dinner.test/soup" />
<meta property="og:image" content="https://dinner.test/soup.png" />
<meta name="twitter:card" content="summary_large_image" />`);
  expect(inHead(soup)).not.toMatch(/canonical|og:url|image/);
  // A page has one address, whether it says something or not.
  expect(inHead(page("/", undefined), SITE)).toBe(
    `<link rel="canonical" href="https://dinner.test/" />`,
  );
  // One of another site is whole already.
  const elsewhere = page("/soup", { picture: "https://pictures.test/a.png?b&c" });
  expect(inHead(elsewhere)).toContain(`content="https://pictures.test/a.png?b&amp;c"`);
  expect(inHead(page("/soup", { picture: "soup.png" }), SITE)).toContain(`"${SITE}/soup.png"`);
});
it("one HTML for many addresses doesn't say which one, nor what nobody knows yet", () => {
  const about = { says: "All about dish [id].", picture: "/dishes/%5Bid%5D.png" };
  const dish = page("/dish/[id]", about, "Dish [id]");
  expect(inHead(dish, SITE)).toBe("");
  const more = { ...about, says: "One of our dishes.", is: { "@type": "Recipe", name: "[id]" } };
  expect(inHead({ ...dish, about: more }, SITE))
    .toBe(`<meta name="description" content="One of our dishes." />
<meta property="og:description" content="One of our dishes." />`);
  expect(inHead(page(undefined, { says: "Nobody has that." }, "Not found"), SITE)).not.toMatch(
    /canonical|og:url/,
  );
});
it("a private page is in no search, and nobody gets a preview of it", () => {
  const about = { says: "What we owe.", picture: "/bill.png", isPrivate: true };
  expect(inHead(page("/bill", about), SITE)).toBe(`<meta name="robots" content="noindex" />
<meta name="description" content="What we owe." />`);
});
it("facts are data that no browser runs, whatever somebody has written into them", () => {
  const name = `</script><script>go()</script><!--`;
  const one = inHead(page("/soup", { is: { "@type": "Recipe", name, "@id": "#soup" } }));
  expect(one).toBe(
    `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Recipe","name":"\\u003c/script>\\u003cscript>go()\\u003c/script>\\u003c!--","@id":"#soup"}</script>`,
  );
  const [, json = ""] = />(.*)<\/script>$/.exec(one) ?? [];
  expect(JSON.parse(json)).toMatchObject({ name });
  // So nobody has to allow it, and the policy is the same on all pages.
  expect(policyFor(one)).toBe(policyFor(""));
  const several = page("/soup", { is: [{ "@type": "Recipe" }, { "@type": ["Thing", "Soup"] }] });
  expect(inHead(several)).toContain(
    `{"@context":"https://schema.org","@graph":[{"@type":"Recipe"},{"@type":["Thing","Soup"]}]}`,
  );
});
it("what a page says takes the place of what the app's own HTML says for all of them", () => {
  const html = `<!doctype html><head><!-- <meta name="description" content="A remark"> -->
<meta content='For all' name='Description'><link rel="icon" href="/a.svg"><link rel=canonical href="/">
<meta property="og:image" content="/all.png"></head><body><meta name="description" content="No head"></body>`;
  const about = aboutIn(page("/soup", { says: "Hot." }), SITE);
  const all = withAbout(html, about);
  expect(all).toContain(`<!-- <meta name="description" content="A remark"> -->`);
  expect(all).toContain(`<link rel="icon" href="/a.svg">`);
  expect(all).not.toMatch(/For all|href="\/">/);
  // It has none of its own, so the one for all of them stays. And what stands in the page is no word about it.
  expect(all).toMatch(/og:image[\s\S]*canonical[\s\S]*<\/head><body><meta name="description"/);
  expect(withAbout(html, [])).toBe(html);
});
it("where the app stands is the name of a site alone", () => {
  const of = (says?: string, others = {}): unknown =>
    siteIn({ ...others, ...(says !== undefined && { PUBLIC_SITE: says }) }).site;
  expect(of("https://dinner.test")).toBe(SITE);
  expect(of(" https://dinner.test/ ")).toBe(SITE);
  expect(of("http://localhost:4000")).toBe("http://localhost:4000");
  expect(of(undefined, { NEXT_PUBLIC_SITE: SITE })).toBe(SITE);
  expect(siteIn({ PUBLIC_SITE: "" })).toEqual({ site: undefined, doubt: undefined });
  expect(siteIn({})).toEqual({ site: undefined, doubt: undefined });
  for (const wrong of [
    ...["dinner.test", "https://dinner.test/shop", "https://dinner.test?a", "https://a@b.test"],
    ...["ftp://dinner.test", "https://", "https://dinner.test/#a"],
  ]) {
    expect(siteIn({ PUBLIC_SITE: wrong }), wrong).toEqual({
      site: undefined,
      doubt:
        "PUBLIC_SITE needs https:// or http:// and the name of the site alone, such as https://example.com",
    });
  }
});
it("one hears of a picture that nobody could show, and of no other one", () => {
  const pages = [
    page("/", { picture: "/a.png" }),
    page("/soup", { picture: "https://pictures.test/a.png" }),
    page("/bill", { picture: "/a.png", isPrivate: true }),
    page("/dish/[id]", { picture: "/[id].png" }),
    page(undefined, { picture: "/none.png" }),
    page("/about", { says: "Us." }),
  ];
  expect(unpicturedIn(pages, undefined)).toEqual([
    "PUBLIC_SITE isn't set, such as PUBLIC_SITE=https://example.com. So the HTML of /, nowhere has no preview picture",
  ]);
  expect(unpicturedIn(pages, SITE)).toEqual([]);
  expect(unpicturedIn(pages.slice(1, 4), undefined)).toEqual([]);
});
