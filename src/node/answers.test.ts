// What somebody gets at each address of a finished app. What Cloudflare says to the same folder stands beside it: its own runtime was asked
// for that, `workerd` in wrangler 4.177. So whoever changes a line here sees where the two go apart.
import { describe, expect, it } from "vitest";
import { type Answer, answerTo, type Site } from "#node/answers";
import { fileFor, headersFor, listsIn, redirectsFor } from "#node/lists";

const PAGES = ["/", "/about", "/week", "/dish/new", "/dish/[id]", "/dish/[id]/pictures/[picture]"];
const OTHERS = ["robots.txt", "sw.js", "Two words.txt"];
const siteOf = (
  ways: readonly string[],
  others: readonly string[],
  own: { readonly headers?: string; readonly redirects?: string } = {},
): Site => {
  const files = [...ways.map(fileFor), ...others, "404.html", "_headers", "_redirects"];
  const [all, addresses] = [files, others].map((some) => some.map((one) => `/${one}`));
  const redirects = redirectsFor(
    ways,
    addresses?.filter((one) => !one.startsWith("/assets/")),
    own.redirects,
  );
  return {
    has: (file) => all?.includes(file) === true,
    ...listsIn(headersFor(own.headers), redirects),
  };
};
const site = siteOf(PAGES, [...OTHERS, "assets/main-AAAA1111.js"], {
  redirects: `/old /about 301
/further/* /week 308
/from/:day /dish/:day 302
/go/* /:splat 301
/out https://elsewhere.test/x 302
/team /about#team 302
/tail/ /about 301`,
  headers: "/sw.js\n  Cache-Control: no-cache\n/old\n  Cache-Control: max-age=60",
});
const ask = (url: string, isPage = true, method = "GET"): Answer =>
  answerTo({ method, url, isPage }, site);

const [YEAR, ASKS] = ["public, max-age=31536000, immutable", "public, max-age=0, must-revalidate"];
/** Cloudflare says the same, to the letter. */
const SAME = "the same";
describe("a page or a file", () => {
  it.each([
    ["/", "/index.html", ASKS, SAME],
    ["/about", "/about.html", ASKS, SAME],
    ["/about?from=mail", "/about.html", ASKS, SAME],
    ["/dish/7", "/dish/any.html", ASKS, SAME],
    ["/dish/7?from=mail", "/dish/any.html", ASKS, SAME],
    ["/dish/a.b", "/dish/any.html", ASKS, SAME],
    ["/dish/S%C3%BC%C3%9F%20sour", "/dish/any.html", ASKS, SAME],
    ["/dish/%E0%A4%A", "/dish/any.html", ASKS, SAME],
    ["/dish/any", "/dish/any.html", ASKS, SAME],
    ["/dish/7/pictures/2", "/dish/any/pictures/any.html", ASKS, SAME],
    // A name of its own beside an address that can be anything.
    ["/dish/new", "/dish/new.html", ASKS, SAME],
    ["/robots.txt", "/robots.txt", ASKS, SAME],
    ["/Two%20words.txt", "/Two words.txt", ASKS, SAME],
    ["/assets/main-AAAA1111.js", "/assets/main-AAAA1111.js", YEAR, SAME],
    // The app says that itself.
    ["/sw.js", "/sw.js", "no-cache", SAME],
    // The same page, only at its own address.
    ["/%61bout", "/about.html", ASKS, "307 to /about"],
  ])("%s", (url, file, cache) => {
    const { status, headers, isThere, ...answer } = ask(url);
    expect([status, answer.file, headers["cache-control"], isThere]).toEqual([
      ...[200, file, cache, true],
    ]);
    expect(headers["content-security-policy"]).toBe("frame-ancestors 'self'");
  });
});
describe("a way to another address", () => {
  it.each([
    // The app's own lines.
    ["/old", 301, "/about", SAME],
    ["/old?a=1", 301, "/about?a=1", SAME],
    ["/further/on/it", 308, "/week", SAME],
    ["/from/monday", 302, "/dish/monday", SAME],
    ["/team?a=1", 302, "/about?a=1#team", SAME],
    ["/out", 302, "https://elsewhere.test/x", SAME],
    ["/tail/", 301, "/about", SAME],
    // Each page has one address.
    ["/about/", 308, "/about", "307"],
    ["/about/?a=1", 308, "/about?a=1", "307"],
    ["/about.html", 308, "/about", "307"],
    ["/index.html", 308, "/", "307"],
    ["/index", 308, "/", "307"],
    ["/dish/7/", 308, "/dish/7", "its 404.html, and the page is right all the same"],
    ["//", 308, "/", "307"],
    // Nobody gets to another site through an address of this one.
    ["/.//example.com/", 308, "/example.com", "307 to /example.com/"],
    ["//example.com/", 308, "/example.com", "307 to /example.com/"],
    ["/\\example.com/", 308, "/example.com", "307 to /example.com/"],
    ["/go//example.com", 301, "/example.com", SAME],
    ["/go/\\example.com", 301, "/example.com", SAME],
    ["/go/%2Fexample.com", 301, "/%2Fexample.com", SAME],
  ])("%s", (url, status, location) => {
    const { headers, ...answer } = ask(url);
    // An address can lead elsewhere tomorrow. For the one with a block of its own, Cloudflare says that one's.
    expect([answer.status, headers["location"], headers["cache-control"], answer.file]).toEqual([
      ...[status, location, "no-store", undefined],
    ]);
  });
});
describe("nothing", () => {
  it.each([
    ["/nowhere", true, "/404.html"],
    ["/dish", true, "/404.html"],
    ["/%2e%2e/%2e%2e/etc/passwd", true, "/404.html"],
    ["/about%2F", true, "/404.html"],
    ["/dish%2Fnew", true, "/404.html"],
    ["/50%", true, "/404.html"],
    // Nobody gets the lists themselves. Nor is this one a page of the app: Cloudflare says 200 to the last.
    ["/_headers", true, "/404.html"],
    ["/_redirects", true, "/404.html"],
    ["/404", true, "/404.html"],
    // Code that asks for a file never gets a page. Cloudflare sends its 404.html for these.
    ["/none.png", false, undefined],
    ["/_headers", false, undefined],
    // And a browser may keep that one for a year there, because its list says so for all below /assets/. The page mends that (again.ts).
    ["/assets/none.js", false, undefined],
    ["/assets/none.js", true, undefined],
  ])("%s, for a page: %s", (url, isPage, file) => {
    const { status, headers, isThere, ...answer } = ask(url, isPage);
    expect([status, answer.file, headers["cache-control"], isThere]).toEqual([
      ...[404, file, "no-store", false],
    ]);
  });
  it("without a 404.html, the status is all", () => {
    const none = { ...site, has: () => false };
    expect(answerTo({ method: "GET", url: "/", isPage: true }, none)).toMatchObject({
      ...{ status: 404, file: undefined, isThere: false },
    });
  });
});
it("says whether the app has something there, also where it only leads somebody to it", () => {
  // `/api/dishes/` can be another server's, and that one may want the slash.
  const all = ["/about/", "/dish/7/", "/old", "/api/dishes/", "/api/dishes", "/robots.txt"];
  expect(all.map((url) => ask(url, false).isThere)).toEqual([
    ...[true, true, true, false, false, true],
  ]);
});
it("only reads, and only takes a path", () => {
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "PATCH"]) {
    expect(ask("/about", true, method)).toEqual({
      status: 405,
      headers: { "cache-control": "no-store", allow: "GET, HEAD" },
      ...{ file: undefined, isThere: false },
    });
  }
  expect(ask("/about", true, "HEAD")).toEqual(ask("/about"));
  expect(["*", "", "http://elsewhere.test/about"].map((url) => ask(url).status)).toEqual([
    ...[400, 400, 400],
  ]);
});
it("what a block takes away is gone, and what comes after that is the only one", () => {
  const own = siteOf(PAGES, [], {
    headers: `/about
  ! Referrer-Policy
/dish/*
  ! content-security-policy
  Content-Security-Policy: frame-ancestors *
  X-Dish: :splat
/week
  Content-Security-Policy: sandbox
/*
  X-Frame-Options: DENY`,
  });
  const at = (url: string): Answer["headers"] =>
    answerTo({ method: "GET", url, isPage: true }, own).headers;
  expect(at("/about")).toEqual({
    "cache-control": ASKS,
    "x-content-type-options": "nosniff",
    "content-security-policy": "frame-ancestors 'self'",
    "x-frame-options": "DENY",
  });
  expect(at("/dish/7")).toMatchObject({
    ...{ "content-security-policy": "frame-ancestors *", "x-dish": "7" },
    "referrer-policy": "strict-origin-when-cross-origin",
  });
  // Otherwise a browser gets both, and keeps to both.
  expect(at("/week")["content-security-policy"]).toBe("frame-ancestors 'self', sandbox");
});
it("with a page at the first part of an address, all files still get there", () => {
  const files = ["robots.txt", "ink@2x.png", "assets/main-AAAA1111.js"];
  const own = siteOf(["/", "/[name]", "/[name]/[thing]"], files);
  const fileAt = (url: string): string | undefined =>
    answerTo({ method: "GET", url, isPage: false }, own).file;
  expect(["/robots.txt", "/ink@2x.png", "/assets/main-AAAA1111.js"].map(fileAt)).toEqual(
    files.map((file) => `/${file}`),
  );
  expect(["/ada", "/ada/soup", "/"].map(fileAt)).toEqual([
    ...["/any.html", "/any/any.html", "/index.html"],
  ]);
  expect(fileAt("/assets/none.js")).toBeUndefined();
});
it("an address of 10,000 letters takes no time", () => {
  const at = performance.now();
  for (const url of [`/${"a/".repeat(5000)}x`, `/dish/${"a".repeat(10_000)}`, "/".repeat(10_000)]) {
    ask(url);
  }
  expect(performance.now() - at).toBeLessThan(1000);
});
