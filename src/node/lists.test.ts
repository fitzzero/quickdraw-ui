import { expect, it } from "vitest";
import { fileFor, headersFor, listsIn, redirectsFor, unreadIn } from "#node/lists";

const WAYS = ["/", "/about", "/dish/new", "/dish/[id]", "/dish/[id]/pictures/[picture]"];

it("each page stands where any host finds it", () => {
  expect([...WAYS, "/board/[board-id]/", "/dish-[id]"].map(fileFor)).toEqual([
    ...["index.html", "about.html", "dish/new.html", "dish/any.html"],
    ...["dish/any/pictures/any.html", "board/any.html"],
    // Only a whole part can be anything.
    "dish-[id].html",
  ]);
});
it("an address that can be anything has a line, and so has whatever has a name of its own beside it", () => {
  // In whichever order somebody has written them.
  expect(redirectsFor([...WAYS].reverse())).toBe(`/dish/new /dish/new 200
/dish/:a /dish/any 200
/dish/:a/pictures/:b /dish/any/pictures/any 200
`);
  expect(redirectsFor(["/", "/about"], ["/robots.txt"])).toBe("");
});
it("a page at the first part of an address takes no file its place", () => {
  const files = ["/robots.txt", "/.well-known/security.txt", "/icons/a/b.png", "/ink@2x.png"];
  // A script would be a page otherwise, and never run. And Cloudflare leads a browser from "@" to "%40", where that line is.
  expect(redirectsFor(["/", "/über", "/[name]", "/[name]/[thing]"], files))
    .toBe(`/%C3%BCber /%C3%BCber 200
/robots.txt /robots.txt 200
/.well-known/security.txt /.well-known/security.txt 200
/ink@2x.png /ink%402x.png 200
/assets/* /assets/:splat 200
/:a /any 200
/:a/:b /any/any 200
`);
  expect(redirectsFor(["/@/[name]"])).toBe("/@/:a /%40/any 200\n");
});
it("the app's own lines come first, without what Cloudflare goes round in circles for", () => {
  const own =
    "# The old ones\r\n/old /about 301\r\n\r\n/team /about.html 200\n/all /index.html 200";
  expect(redirectsFor(["/dish/[id]"], [], own)).toBe(`/old /about 301
/team /about 200
/all / 200
/dish/:a /dish/any 200
`);
});
it("says which lines count for nothing", () => {
  const wrong = [
    "/api/* https://elsewhere.test/:splat 200",
    ...["/a /b 404", "/a /b 301!", "/a", "/a /b 302 Country=us", "a /b"],
    ...["/a http://elsewhere.test/", "/a //elsewhere.test/", "/a https://:b.elsewhere.test/"],
  ];
  const right = ["/a /b", "/a /b 301 # moved", "/a https://elsewhere.test:8080/:b?c#d 308"];
  expect(unreadIn([...wrong, ...right].join("\n"))).toEqual(
    wrong.map((line) => `public/_redirects: no host can do what this says: ${line}`),
  );
  // Cloudflare counts from the first line with a word on.
  const [plain, open] = [50, 98].map((count, one) =>
    Array.from({ length: count }, (_, k) => `/${"ab"[one]}${k}${one ? "/:c" : ""} /d 301`),
  ) as [string[], string[]];
  const all = [...plain, ...open, "/e /f 301", "/g/:a /h 301"];
  expect(unreadIn(all.join("\n"))).toEqual([]);
  expect(unreadIn([...all, "/i /j", "/k /l 301"].join("\n"))).toEqual([
    `_redirects: Cloudflare reads 100 lines from the first one on that has a ":" or a "*", and leaves out the last 2. That begins with "/i /j 302"`,
  ]);
});

it("a browser keeps what has its content in its name, and only our own site shows the app in a frame", () => {
  expect(headersFor()).toBe(`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'self'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);
});
it("what the app says about the same files takes the place of ours, in one block", () => {
  const own = `# For a partner
/*
  content-security-policy: frame-ancestors https://a.test
  ! Referrer-Policy
  ! X-Powered-By
  X-Own: 1
/sw.js
  Cache-Control: no-cache
/*
  X-Own: 2
/assets/*
  ! Cache-Control
`;
  // Of two blocks for the same addresses, Cloudflare makes one that says both values, and takes nothing away.
  expect(headersFor(own)).toBe(`/*
  ! X-Powered-By
  X-Content-Type-Options: nosniff
  content-security-policy: frame-ancestors https://a.test
  X-Own: 1, 2
/sw.js
  Cache-Control: no-cache
`);
});
it("reads blocks by their addresses, and leaves those with a site's name to Cloudflare", () => {
  const { headers } = listsIn(
    "/b\n  X-B: 1\nhttps://:sub.workers.test/*\n  X-Robots-Tag: noindex\n/*\n  Link: </a>; rel=x\n",
    "",
  );
  expect(headers.map(({ set }) => [...set.values()])).toEqual([
    [["Link", "</a>; rel=x"]],
    [["X-B", "1"]],
  ]);
});
