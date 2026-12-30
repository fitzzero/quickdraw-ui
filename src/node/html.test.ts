import { afterEach, beforeEach, expect, it } from "vitest";
import { App } from "#node/fixture";
import { sourcesIn, usualHtml, withAddresses, withFirst, withLast } from "#node/html";

let app: App;
beforeEach(() => {
  app = new App({
    ...{
      "main.ts": "",
      "src/board.ts": "",
      "src/board.css": "",
      "src/old.js": "",
      "src/old.ts": "",
    },
    ...{ "public/theme.js": "", "public/favicon.svg": "" },
  });
});
afterEach(() => app.end());
const sources = (html: string, file = "index.html"): readonly string[] =>
  sourcesIn(html, file, app.folder);
const script = (src: string): string => `<script type="module" src="${src}"></script>`;

it("an HTML file names what a browser gets, and that can be made of TypeScript", () => {
  expect(sources(script("main.js"))).toEqual(["main.ts"]);
  expect(sources(script("./main.ts"))).toEqual(["main.ts"]);
  expect(sources(script("/src/board.js"))).toEqual(["src/board.ts"]);
  // When both are there, it's the one that it names.
  expect(sources(script("src/old.js"))).toEqual(["src/old.js"]);
  const own = `<link rel="stylesheet" href='../../src/board.css'>\n${script("../../src/board.ts")}`;
  expect(sources(own, "public/board/[id].html")).toEqual(["src/board.css", "src/board.ts"]);
  // Nobody has it, and esbuild says that better.
  expect(sources(script("src/none.js"))).toEqual(["src/none.js"]);
});
it("what is another site's, stands in `public` or in a remark stays as it is", () => {
  for (const one of [
    script("https://elsewhere.test/count.js"),
    script("//elsewhere.test/count.js"),
    script("/theme.js"),
    `<script src="/theme.js"></script>`,
    `<script>import("main.js")</script>`,
    `<!-- ${script("main.js")} -->`,
    `<link rel="icon" href="/favicon.svg" />`,
    `<img src="main.js">`,
  ]) {
    expect(sources(one), one).toEqual([]);
    expect(withAddresses(one, "index.html", app.folder, () => "/other")).toBe(one);
  }
});
it("a script of the app that is no module says what is missing", () => {
  expect(() => sources(`<script src="main.js"></script>`)).toThrow(
    `index.html: the script "main.js" needs type="module"`,
  );
});
it("each of them gets the address at which a browser finds it, and everything around it stays", () => {
  const html = `<p>main.js</p><script\n  type="module" src="main.js" async></script>`;
  expect(withAddresses(html, "index.html", app.folder, (file) => `/assets/${file}`)).toBe(
    `<p>main.js</p><script\n  type="module" src="/assets/main.ts" async></script>`,
  );
});
it("puts something in front of all scripts, and at the end of the head", () => {
  const html = `<!doctype html><!-- <script> --><html><head><meta charset="utf-8"><script>1</script></head><body>`;
  expect(withFirst(html, "[A]")).toContain(`<meta charset="utf-8">[A]<script>1`);
  expect(withLast(html, "[A]")).toContain("</script>[A]</head>");
  // As in the README, where nobody has written a head.
  const small = `<!doctype html><title>Dinner</title><div id="app"></div>${script("main.js")}`;
  expect(withFirst(small, "[A]")).toContain(`</title>[A]<div`);
  expect(withLast(small, "[A]")).toContain(`</title>[A]<div`);
  expect(withFirst("<title>One moment</title>", "[A]")).toBe("<title>One moment</title>[A]");
});
it("an app without an HTML of its own gets one with its colors and its icons", () => {
  const html = usualHtml(app.folder, ["#fcfbf8", "#121316"]);
  expect(html).toContain("html { background: light-dark(#fcfbf8, #121316); }");
  expect(html).toContain(`media="(prefers-color-scheme: dark)" content="#121316"`);
  expect(html).toContain(`<link rel="icon" href="/favicon.svg" />`);
  expect(html).not.toContain("manifest");
  app.remove("public/favicon.svg");
  app.write("public/site.webmanifest", "{}");
  const other = usualHtml(app.folder, undefined);
  // Then the browser asks for none, and says nothing about a missing one.
  expect(other).toContain(`<link rel="icon" href="data:," />`);
  expect(other).toContain(`<link rel="manifest" href="/site.webmanifest" />`);
  expect(other).not.toMatch(/background|theme-color|undefined/);
});
