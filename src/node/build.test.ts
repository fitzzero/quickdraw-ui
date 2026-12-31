// The finished files, for the app of docs/develop.md and for some that have more. browser/finished.spec.ts opens them.
import { randomBytes, webcrypto } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, type TestContext, vi } from "vitest";
import { SEVERAL } from "#node/fixture";
import { Finished } from "#node/fixture-finished";
import { filesOn } from "../../scripts/examples";

// Each of these builds an app, and also asks it which pages it has.
vi.setConfig({ testTimeout: 60_000 });

const DOCS = filesOn(readFileSync("docs/develop.md", "utf8"));
const SMALL = filesOn(readFileSync("README.md", "utf8"));
function begin({ onTestFinished }: TestContext, files: Readonly<Record<string, string>>): Finished {
  const app = new Finished(files);
  onTestFinished(() => app.end());
  return app;
}

it.concurrent("makes files of the app in the docs, and each address in there has one", async (test) => {
  const app = begin(test, DOCS);
  const { pages, doubts } = await app.build();
  expect(doubts).toEqual([]);
  expect(app.made().filter((file) => !file.startsWith("assets/"))).toEqual([
    ...["404.html", "_headers", "_redirects", "about.html", "dish/any.html", "index.html"],
  ]);
  expect(
    ["index.html", "about.html", "dish/any.html", "404.html"].map((file) => app.titleOf(file)),
  ).toEqual([...["Dishes", "About", "A dish", "Not found"]]);
  expect(app.text("_redirects")).toBe("/dish/:a /dish/any 200\n");
  const asked = app.askedBy("index.html");
  expect(asked).toEqual([
    expect.stringMatching(/^script \/assets\/main-\w+\.js$/),
    // What both scripts share. A browser would only hear of it once it has the first one.
    expect.stringMatching(/^link \/assets\/chunk-\w+\.js$/),
  ]);
  asked.forEach((one) => expect(app.made()).toContain(one.split(" /")[1]));
  expect(app.text("index.html")).toContain("light-dark(#fcfbf8, #121316)");
  // All that one sees of a page stands in it. No dish is called "[id]", so that one only has what is around a dish.
  const shown = ["index.html", "about.html", "dish/any.html", "404.html"].map((file) =>
    app.shownBy(file),
  );
  expect(shown).toEqual([
    ...["DishesAboutWhat do we eat tonight?", "DishesAboutWe are hungry", "DishesAbout"],
    "DishesAboutThere is nothing here",
  ]);
  // A build knows its folder by this.
  expect(app.text("_headers").split("\n")[0]).toBe("# quickdraw-ui");
  // What only somebody who develops needs is in none of them.
  const all = app
    .made()
    .map((file) => app.text(file))
    .join("\n");
  expect(all).not.toMatch(/lately|develops|quickdraw-ui-made/);
  // All pages stand in one file, so each of them needs as much. docs/develop.md says how much that is.
  expect(pages.map(({ page }) => page)).toEqual(["/", "/about", "/dish/[id]", "nowhere"]);
  const [{ first, later } = { first: 0, later: 0 }] = pages;
  expect(new Set(pages.map((one) => `${one.first} ${one.later}`)).size).toBe(1);
  const says = /needs (\S+) KB, and (\S+) KB come later/.exec(
    readFileSync("docs/develop.md", "utf8"),
  );
  expect(Math.abs(first - Number(says?.[1])), `it's ${first.toFixed(1)}`).toBeLessThan(4);
  expect(Math.abs(later - Number(says?.[2])), `it's ${later.toFixed(1)}`).toBeLessThan(2);
});
/** A page with this much more in it: random letters, which nobody can pack. */
const heavy = (page: string, letters: number): string =>
  `${page}\nconsole.log("${randomBytes(letters).toString("base64url").slice(0, letters)}");`;
it.concurrent("each page names its own code, and nobody downloads that of another one", async (test) => {
  const app = begin(test, {
    ...SEVERAL,
    "src/dish.ts": heavy(SEVERAL["src/dish.ts"] ?? "", 30_000),
  });
  const { pages } = await app.build();
  const codeOf = (page: string): string =>
    app.made().find((file) => new RegExp(`^assets/${page}-\\w+\\.js$`).test(file)) ?? "none";
  const all = ["home", "dish", "nowhere"].map(codeOf);
  const namesOf = (file: string): readonly boolean[] =>
    all.map((one) => app.text(file).includes(`/${one}"`));
  expect(["index.html", "dish/new.html", "dish/any.html", "404.html"].map(namesOf)).toEqual([
    ...[
      [true, false, false],
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ],
  ]);
  // What only another page needs is no part of what comes later: it comes when somebody goes there.
  const [home, own, dish] = pages.map(({ first, later }) => [first, later] as const);
  expect([home, pages[3]?.later]).toEqual([own, home?.[1]]);
  const more = (dish?.[0] ?? 0) - (home?.[0] ?? 0);
  expect([more > 20, more < 25]).toEqual([true, true]);
  expect(dish?.[1]).toBe(home?.[1]);
});
it.concurrent("every script that a page begins with is named in its HTML, with all that it imports", async (test) => {
  const app = begin(test, SEVERAL);
  await app.build();
  for (const file of app.made().filter((one) => one.endsWith(".html"))) {
    const named = app.askedBy(file).map((one) => one.replace(/^\w+ /, ""));
    for (const address of named) {
      const imports = app.text(address.slice(1)).matchAll(/(?:from|import)\s*"\.\/([^"]+)"/g);
      for (const [, one] of imports) {
        expect(named, `${file} → ${address}`).toContain(`/assets/${one}`);
      }
    }
    expect(new Set(named).size, file).toBe(named.length);
  }
});
it.concurrent("a browser runs what stands in each HTML, and nothing that somebody else writes in there", async (test) => {
  const app = begin(test, {
    ...SEVERAL,
    // With the ends of lines that Windows has. A browser counts each of them as one letter.
    "index.html": `<!doctype html>\r\n<html lang="de">\r\n<head><meta charset="utf-8">\r\n<script>\r\n  let own = 1;\r\n</script></head>\r\n<div id="app"></div>`,
    "public/board.html": `<!doctype html><title>A board</title><script type="module" src="../src/home.ts"></script>`,
  });
  await app.build();
  const pages = app.made().filter((file) => file.endsWith(".html"));
  expect(pages).toHaveLength(5);
  const all: string[][] = [];
  for (const file of pages) {
    const html = app.text(file);
    const [, policy = ""] =
      /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html) ?? [];
    const scripts = Array.from(
      html.matchAll(/<script>([\s\S]*?)<\/script>/g),
      ([, one = ""]) => one,
    );
    const hashes = await Promise.all(
      scripts.map(async (one) => {
        const sum = await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(one));
        return `'sha256-${Buffer.from(sum).toString("base64")}'`;
      }),
    );
    expect(policy, file).toBe(
      `script-src 'self' ${hashes.join(" ")}; object-src 'none'; base-uri 'none'`,
    );
    // The lines for a missing file come before anything that can be missing.
    expect(html.indexOf(scripts[0] ?? ""), file).toBeLessThan(
      html.search(/ (?:src|href)="\/assets\//),
    );
    all.push(hashes);
  }
  expect(app.text("index.html")).not.toContain("\r");
  // Each page has the same two of ours, whatever it says and shows. A document has no first picture, so it only has the first one.
  const [again, first, own] = all[0] ?? [];
  expect(new Set([again, first, own]).size).toBe(3);
  expect(all).toEqual([
    ...[[again, first, own], [again], [again, first, own], [again, first, own]],
    [again, first, own],
  ]);
});
it.concurrent("each page stands in its HTML with its own look, and says what it's about", async (test) => {
  const says = `</script><!-- & "Soup"`;
  const lab = "<!doctype html><title>The lab</title>";
  const app = begin(test, {
    ...SEVERAL,
    "public/lab.html": lab,
    "src/soup.png": "soup",
    "src/files.d.ts": `declare module "*.png" { const a: string; export default a; }`,
    "src/home.ts": (SEVERAL["src/home.ts"] ?? "")
      .replace("import Drawing", `import soup from "./soup.png";\nimport Drawing`)
      .replace(
        "show:",
        `about: { says: ${JSON.stringify(says)}, picture: soup, is: { "@type": "Recipe", name: ${JSON.stringify(says)} } }, show:`,
      ),
    "src/dish.ts": (SEVERAL["src/dish.ts"] ?? "")
      .replace(
        "import Drawing",
        `import { bones, inDark } from "@fitzzero/quickdraw-ui/skin";\nimport Drawing`,
      )
      .replace("show:", `skin: inDark(bones), about: "One dish.", show:`),
  });
  const { doubts } = await app.build({ PUBLIC_SITE: "https://dinner.test/" });
  expect(doubts).toEqual([]);
  const [home, dish] = [app.text("index.html"), app.text("dish/any.html")];
  const [soup = ""] = app.made().filter((file) => file.endsWith(".png"));
  expect(home).toContain(`content="&lt;/script>&lt;!-- &amp; &quot;Soup&quot;"`);
  expect(home).toContain(`<meta property="og:image" content="https://dinner.test/${soup}" />`);
  expect(home).toContain(`<link rel="canonical" href="https://dinner.test/" />`);
  const [, facts = ""] = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(home) ?? [];
  expect(JSON.parse(facts)).toEqual({
    ...{ "@context": "https://schema.org", "@type": "Recipe", name: says },
  });
  // A document of its own says all of that itself.
  expect(app.text("lab.html")).toBe(lab);
  // It stands at many addresses, so it says at none.
  expect(dish).toContain(`<meta name="description" content="One dish." />`);
  expect(dish).not.toMatch(/canonical|og:url/);
  expect([home, dish].map((html) => /light-dark\([^)]*\)/.exec(html)?.[0])).toEqual([
    ...["light-dark(#fcfbf8, #121316)", "light-dark(#121316, #121316)"],
  ]);
  const without = await app.build({ PUBLIC_SITE: "dinner.test" });
  expect(without.doubts).toEqual([
    "PUBLIC_SITE needs https:// or http:// and the name of the site alone, such as https://example.com",
    "PUBLIC_SITE isn't set, such as PUBLIC_SITE=https://example.com. So the HTML of /, /dish/new has no preview picture",
  ]);
  expect(app.text("index.html")).not.toMatch(/canonical|og:image/);
});
it.concurrent("a page that needs a browser isn't in its HTML, and one line says why", async (test) => {
  const app = begin(test, {
    ...SEVERAL,
    "src/dish.ts": (SEVERAL["src/dish.ts"] ?? "").replace(
      "show:",
      "start: () => ({ me: document.cookie }), show:",
    ),
    "src/nowhere.ts": (SEVERAL["src/nowhere.ts"] ?? "").replace(
      `tab: "Not found"`,
      `tab: "Not <b>here</b> & now"`,
    ),
  });
  expect((await app.build()).doubts).toEqual([
    "src/dish.ts:5: document is not defined. So the HTML of /dish/[id] is empty until its script runs",
  ]);
  expect(["dish/any.html", "404.html"].map((file) => app.shownBy(file))).toEqual(["", "Not found"]);
  expect(["dish/any.html", "404.html"].map((file) => app.titleOf(file))).toEqual([
    "",
    "Not &lt;b>here&lt;/b> &amp; now",
  ]);
  // With an HTML of its own, what stands in there stays.
  app.write(
    "index.html",
    `<!doctype html><title lang="de">Essen</title><div id="app"><svg><title>A pan</title></svg></div>`,
  );
  await app.build();
  expect(["dish/any.html", "index.html"].map((file) => app.titleOf(file))).toEqual([
    "Essen",
    "Dishes",
  ]);
  // But in the place of the page it only stands until the page is there.
  const pan = "<title>A pan</title>";
  expect(["dish/any.html", "index.html"].map((file) => app.text(file).includes(pan))).toEqual([
    ...[true, false],
  ]);
  app.write("index.html", `<!doctype html><div id="app"></div><svg>${pan}</svg>`);
  await app.build();
  expect(app.titleOf("index.html")).toBe("Dishes");
  expect(app.text("index.html")).toContain(pan);
});
it.concurrent("the app's own lines get into both lists, and one hears of those that nobody can read", async (test) => {
  const many = Array.from({ length: 101 }, (_, k) => `/a${k}/:b /about 301`);
  const app = begin(test, {
    ...SEVERAL,
    "public/_headers": "/*\n  ! Referrer-Policy\n/sw.js\n  Cache-Control: no-cache",
    "public/_redirects": ["/old /dish/new 301", "/api/* https://api.test/:splat 200", ...many].join(
      "\n",
    ),
    ...{ "public/robots.txt": "Allow: /", "public/board/[id].html": "<title>A board</title>" },
  });
  expect((await app.build()).doubts).toEqual([
    "public/_redirects: no host can do what this says: /api/* https://api.test/:splat 200",
    `_redirects: Cloudflare reads 100 lines from the first one on that has a ":" or a "*", and leaves out the last 4. That begins with "/a100/:b /about 301"`,
  ]);
  expect(app.text("_redirects").split("\n").at(0)).toBe("/old /dish/new 301");
  expect(app.text("_redirects")).toMatch(
    /\n\/dish\/new \/dish\/new 200\n\/board\/:a \/board\/any 200\n\/dish\/:a \/dish\/any 200\n$/,
  );
  expect(app.text("_headers")).not.toContain("Referrer-Policy");
  expect(app.text("_headers")).toMatch(
    /\/assets\/\*\n {2}Cache-Control: .*immutable\n\/sw\.js\n {2}Cache-Control: no-cache\n$/,
  );
  // A page at the first part of an address takes no file its place.
  app.change("src/app.ts", `"/dish/[id]":`, `"/[name]":`);
  app.write("public/_redirects", "");
  await app.build();
  expect(app.text("_redirects")).toBe(
    "/robots.txt /robots.txt 200\n/board/:a /board/any 200\n/:a /any 200\n",
  );
});
it.concurrent("the app's own file for that runs first, also when its package.json says that nothing in it does", async (test) => {
  const main = `import { app } from "./app";\napp.play(document.getElementById("own")!);\nconsole.log("It runs");`;
  const app = begin(test, {
    ...SEVERAL,
    "package.json": `{ "type": "module", "sideEffects": false }`,
    "src/main.ts": main,
  });
  await app.build();
  const [first = ""] = app.askedBy("index.html");
  expect(app.text(first.replace("script /", ""))).toContain("It runs");
  // An HTML of its own can name it, and then it's in there once.
  app.write(
    "index.html",
    `<!doctype html><title>Dinner</title><div id="own"></div>\n<script type="module" src="src/main.js"></script>`,
  );
  await app.build();
  expect(app.text("index.html").match(/<script type="module"/g)).toHaveLength(1);
  expect(app.askedBy("index.html").find((one) => one.startsWith("script"))).toBe(first);
});
it.concurrent("only values that are for everybody are in the files", async (test) => {
  const app = begin(test, {
    ...SEVERAL,
    "src/main.ts": `console.log(process.env.PUBLIC_API, process.env.NEXT_PUBLIC_ID, process.env.SECRET, process.env.NODE_ENV, process.env);
import("./app");`,
    ".env": "SECRET=not-for-you\nPUBLIC_API=https://api.elsewhere.test\nNEXT_PUBLIC_ID=twelve",
  });
  await app.build({ PUBLIC_API: "https://api.example.test", HOME: "/home/somebody" });
  const all = app
    .made()
    .map((file) => app.text(file))
    .join("\n");
  ["https://api.example.test", "twelve", "production"].forEach((one) => expect(all).toContain(one));
  for (const one of ["not-for-you", "api.elsewhere", "/home/somebody", app.folder]) {
    expect(all).not.toContain(one);
  }
});
it.concurrent("what lies in `public` goes along, and an HTML file in there is a document of its own", async (test) => {
  const board = `<!doctype html><title>A board</title><link rel="stylesheet" href="../../src/board.css">
<img src="/paper.svg"><script type="module" src="../../src/board.ts"></script>`;
  const app = begin(test, {
    ...SEVERAL,
    ...{
      "public/robots.txt": "Allow: /",
      "public/.well-known/a/b": "c",
      "public/paper.svg": "<svg/>",
    },
    ...{ "public/board/[id].html": board, "public/404.html": "Nobody ever sees this one" },
    "src/board.css": `body { background: url("/paper.svg"), url("./ink.png"); }`,
    ...{ "src/ink.png": "ink", "src/board.ts": `import("./later");\nconsole.log("board");` },
    "src/later.ts": `console.log("later");`,
  });
  await app.build();
  expect(app.made()).toEqual(
    expect.arrayContaining(["robots.txt", ".well-known/a/b", "paper.svg"]),
  );
  const asked = app.askedBy("board/any.html");
  expect(app.made()).not.toContain("board/[id].html");
  expect(asked).toEqual([
    expect.stringMatching(/^link \/assets\/board-\w+\.css$/),
    expect.stringMatching(/^script \/assets\/board-\w+\.js$/),
  ]);
  const [style = "", ink = ""] = [
    /^link \/(\S+)/.exec(asked[0] ?? "")?.[1],
    app.made().find((file) => /^assets\/ink-\w+\.png$/.test(file)),
  ];
  expect(app.text(style).replaceAll('"', "")).toContain(`url(/paper.svg),url(/${ink})`);
  // A host sends this one for each address that it doesn't have, so it's always the app's.
  expect(app.titleOf("404.html")).toBe("Not found");
  app.write("public/index.html", "<title>The front</title>");
  await app.build();
  expect([app.text("index.html"), app.text("404.html").includes("/assets/main-")]).toEqual([
    "<title>The front</title>",
    true,
  ]);
});
it.concurrent("one page without addresses is its index.html, and nothing stands in for what isn't there", async (test) => {
  const app = begin(test, SMALL);
  const { pages } = await app.build();
  expect(app.made().filter((file) => !file.startsWith("assets/"))).toEqual([
    "_headers",
    "index.html",
  ]);
  expect(app.askedBy("index.html")[0]).toMatch(/\/assets\/main-\w+\.js$|\/assets\/chunk-/);
  expect(pages.map(({ page, first, later }) => [page, first > 40, later > 20])).toEqual([
    ["/", true, true],
  ]);
});
it.concurrent("an HTML without any script stays as somebody has written it", async (test) => {
  const app = begin(test, { "index.html": "<!doctype html><title>Only words</title>" });
  expect(await app.build()).toEqual({ pages: [{ page: "/", first: 0, later: 0 }], doubts: [] });
  expect(app.made()).toEqual(["_headers", "index.html"]);
  expect(app.text("index.html")).toBe("<!doctype html><title>Only words</title>");
});

it.concurrent("a folder with something else in it stays", async (test) => {
  const app = begin(test, {
    ...SEVERAL,
    "dist/server.js": "compiled",
  });
  expect(await app.mistakes()).toEqual([
    "quickdraw-ui: dist has something in it that isn't from here, so it stays. Take it away first, or name another folder: --to www",
  ]);
  expect(app.made()).toEqual(["server.js"]);
  // One of ours is emptied, also when somebody has put something into it.
  app.write("dist/index.html", "old");
  app.write("dist/assets/main-OLD.js", "old");
  app.write("dist/.git/HEAD", "ref: refs/heads/pages");
  await app.build();
  expect(app.made()).not.toEqual(expect.arrayContaining(["server.js"]));
  expect(app.made().filter((file) => file.includes("OLD"))).toEqual([]);
  expect(app.text("index.html")).not.toBe("old");
  // Whoever publishes the folder with git keeps what they have published.
  expect(app.text(".git/HEAD")).toBe("ref: refs/heads/pages");
});
it.concurrent("an app without a page at its very front still knows its own folder", async (test) => {
  const app = begin(test, SEVERAL);
  await app.build();
  // As for one below a folder of a site.
  app.change("src/app.ts", `"/":`, `"/shop":`);
  await app.build();
  expect(app.made().filter((file) => file.endsWith(".html"))).toEqual([
    ...["404.html", "dish/any.html", "dish/new.html", "shop.html"],
  ]);
  await app.build();
  expect(app.made()).toContain("shop.html");
});
it.concurrent("with a mistake it says all of them, and what was there before stays", async (test) => {
  const app = begin(test, SEVERAL);
  await app.build();
  const before = app.made();
  app.write("src/dish.ts", "export default {\n;");
  app.write(
    "src/home.ts",
    `import { nothing } from "./drawing";\nimport "./none";\nexport default nothing;`,
  );
  expect(await app.mistakes()).toEqual([
    `src/dish.ts:2: Expected identifier but found ";"`,
    `src/home.ts:2: Could not resolve "./none"`,
  ]);
  expect(app.made()).toEqual(before);
});
it.concurrent("a mistake that only shows when the app runs ends it as well, and nothing is there then", async (test) => {
  const app = begin(test, SEVERAL);
  app.change("src/app.ts", "export const app", "document.title;\nexport const app");
  expect(await app.mistakes()).toEqual([
    "src/app.ts:3: document is not defined. This file also runs without a browser, so that belongs into src/main.ts",
  ]);
  expect(existsSync(join(app.folder, "dist"))).toBe(false);
});
it.concurrent("says what could be a mistake, although it works", async (test) => {
  const app = begin(test, SEVERAL);
  app.change(
    "src/app.ts",
    "export const app",
    "if (typeof app === 'nothing') console.log();\nexport const app",
  );
  expect((await app.build()).doubts).toEqual([
    expect.stringMatching(
      /^src\/app\.ts:3: The "typeof" operator will never evaluate to "nothing"/,
    ),
  ]);
});
it.concurrent("writes choice sheets and words into /assets, keeps one policy hash across pages, and preloads only the active look", async (test) => {
  const app = begin(test, {
    ...DOCS,
    "package.json": `{ "name": "dinner-table", "type": "module" }`,
    "src/files.d.ts": `declare module "*.woff2" { const src: string; export default src; }`,
    "src/inter.woff2": "woff2-bytes",
    "src/evening.ts": `import { asLook, dress } from "@fitzzero/quickdraw-ui/flesh";
import { bones, inDark, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import Drawing from "./drawing";
import inter from "./inter.woff2";
const start = asLook(withoutNames(inDark(bones)));
export default dress(Drawing, {
  ...start,
  name: "Evening",
  words: { ...start.words, font: "Inter, sans-serif" },
  fonts: { Inter: inter },
  behind: { fill: 0x15101eff },
});`,
    "src/app.ts": `import { each, fill } from "@fitzzero/quickdraw-ui/draw";
import { bones, inLight, withoutNames } from "@fitzzero/quickdraw-ui/skin";
import { type Now, type Page, pages } from "@fitzzero/quickdraw-ui/web/pages";
import Drawing from "./drawing";
type Shared = { look?: "day" | "evening"; language: "en" | "de" };
const day = withoutNames(inLight(bones));
const bar = ({ here }: Now<Shared>) => ({
  Dishes: { to: app.to("/"), on: here.path === "/" },
  About: { to: app.to("/about"), on: here.path === "/about" },
});
const all: Page<Shared> = {
  tab: ({ language }) => (language === "de" ? "Gerichte" : "Dishes"),
  show: (now) =>
    fill(Drawing, "All dishes", {
      Bar: bar(now),
      Dish: each([{ id: 1, name: now.language === "de" ? "Suppe" : "Soup" }], ({ id, name }) => ({
        Name: { says: name, to: app.to("/dish/[id]", { id }) },
      })),
    }),
};
const about: Page<Shared> = {
  tab: "About",
  skin: () => import("./evening"),
  show: (now) => fill(Drawing, "About us", { Bar: bar(now) }),
};
const nowhere: Page<Shared> = {
  tab: "Not found",
  show: (now) => fill(Drawing, "Not found", { Bar: bar(now) }),
};
export const app = pages(
  { "/": all, "/dish/[id]": all, "/about": about },
  {
    nowhere,
    start: (): Shared => ({ language: "en" }),
    keeps: { look: ["day", "evening"], language: ["de"] },
    skin: ({ look, here }) =>
      (look ?? (here.isDark ? "evening" : "day")) === "evening" ? () => import("./evening") : day,
  },
);`,
  });
  await app.build();
  const made = app.made();
  expect(made.filter((f) => f.endsWith(".html"))).toEqual([
    "404.html",
    "about.html",
    "dish/any.html",
    "index.html",
  ]);
  expect(made.some((f) => /^assets\/look-\w+\.css$/.test(f))).toBe(true);
  expect(made.some((f) => /^assets\/colors-\w+\.css$/.test(f))).toBe(true);
  expect(made.some((f) => /^assets\/first-\w+\.json$/.test(f))).toBe(true);
  // Multi-look `/` must not statically preload `evening`'s font or chunk in `<head>`; single-look `/about` does.
  expect(app.text("index.html")).not.toMatch(/rel="preload"[^>]*as="font"/);
  expect(app.text("about.html")).toMatch(
    /rel="preload" href="\/assets\/inter-\w+\.woff2" as="font" type="font\/woff2" crossorigin/,
  );
  // Every HTML page has the exact same inline script hashes, and none leaks `app.folder`.
  const policies = ["index.html", "about.html", "dish/any.html", "404.html"].map(
    (f) => /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(app.text(f))?.[1],
  );
  expect(new Set(policies).size).toBe(1);
  const everything = made.map((f) => app.text(f)).join("\n");
  expect(everything).toContain(`"app":"dinner-table"`);
  expect(everything).not.toContain(app.folder);
});
