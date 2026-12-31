// Where the first picture of a page goes in its HTML, and in that of somebody's own app.
import { expect, it } from "vitest";
import { ITSELF } from "#node/finished";
import { compileChoices, saidOf, withPicture } from "#node/picture";
import type { Outputs } from "#node/outputs";
import type { OnePage } from "#node/ways";
import { FIRST_ID } from "#web/early";

type Windows = OnePage["windows"];
const phone = { wide: 0, head: "<style>P</style>", body: "<main>phone $& $1</main>", views: {} };
const desk = { wide: 900, head: "<style>D</style>", body: "<main>desk</main>", views: {} };
const place = (html: string, windows: Windows = [phone]): string => withPicture(html, windows);

it("one sees the page of a phone in the element of the app, and the others wait behind it", () => {
  const html = `<!doctype html><html><head><title>A</title></head><body><div id="app"></div><p>B</p></body></html>`;
  expect(place(html, [phone, desk])).toBe(
    `<!doctype html><html><head><title>A</title><style>P</style></head><body><div id="app" class="qd still"><main>phone $& $1</main></div>
<template data-wide="900"><style>D</style><main>desk</main></template><p>B</p></body></html>`,
  );
  expect(place(html, [])).toBe(html);
});
it("the element of the app keeps its own classes and what else it says, however somebody has written that", () => {
  for (const [start, shown] of [
    [`<div class="wide" id="app">`, `<div class="wide qd still" id="app">`],
    [
      `<div class='wide' data-a="1 > 0" id='app'>`,
      `<div class="wide qd still" data-a="1 > 0" id='app'>`,
    ],
    ["<div id=app class=wide>", `<div id=app class="wide qd still">`],
    [`<DIV ID="app" hidden>`, `<DIV ID="app" hidden class="qd still">`],
    [`<div id="app" />`, `<div id="app" class="qd still">`],
    [`<div\n  id="app"\n>`, `<div\n  id="app" class="qd still">`],
  ] as const) {
    expect(place(`${start}One moment</div>`), start).toBe(
      `<style>P</style>${shown}<main>phone $& $1</main></div>`,
    );
  }
});
it("whatever stood there goes, up to where that element ends", () => {
  const html = `<div id="app"><div><divider></divider></div><!-- </div> --><style>.a > b::after { content: "</div>"; }</style></div><div>Beside</div>`;
  expect(place(html)).toBe(
    `<style>P</style><div id="app" class="qd still"><main>phone $& $1</main></div><div>Beside</div>`,
  );
  // But an app whose script stands in there still has to begin.
  const script = `<script type="module" src="/assets/main-1.js"></script>`;
  expect(place(`<body id="app"><p>One moment</p>${script}</body>`)).toContain(
    `<main>phone $& $1</main>${script}</body>`,
  );
});
it("an HTML stays to the letter when that element isn't there, or nobody sees where it ends", () => {
  for (const html of [
    `<div id="own"></div>`,
    `<!-- <div id="app"></div> --><div id="application"></div>`,
    `<script>const html = '<div id="app"></div>';</script>`,
    `<title><div id="app"></div></title>`,
    `<div data-id="app"></div>`,
    `<div id="app"><p>`,
  ]) {
    expect(place(html), html).toBe(html);
  }
});
it("the style sheets come before the page, also where nobody has written a head", () => {
  const html = `<title>A</title><nav><a href="/">B</a></nav><main id="app"></main><div>C</div>`;
  expect(place(html)).toMatch(/<\/nav><style>P<\/style><main id="app"/);
  expect(place(`<header><div>A</div></header><main id="app"></main>`)).toMatch(
    /^<header><style>P<\/style><div>/,
  );
});

const page = (path: string | undefined, windows: Windows, title = "Soup"): OnePage => ({
  ...ITSELF,
  ...{ path, windows, title },
});
/** What the lines in the head read there. */
const read = (one: OnePage): unknown => {
  const [, json = ""] =
    new RegExp(`^<script id="${FIRST_ID}" type="application/json">([^<]*)</script>$`).exec(
      saidOf(one, ["/", "/dish/[id]"]),
    ) ?? [];
  return JSON.parse(json);
};
it("says what scrolls in each window, and no word of it can end the element", () => {
  const views = { "Home.</script>": [3, 0] } as const;
  expect(read(page("/", [{ ...phone, views }, desk]))).toEqual({
    path: "/",
    windows: [
      [0, views],
      [900, {}],
    ],
  });
});
it("says which address a page is for, and whether one would read the name of a word there", () => {
  const windows = [[0, {}]];
  const path = "/dish/[id]";
  expect(read(page(path, [phone]))).toEqual({ path, windows });
  expect(read(page(path, [phone], "Dish [id]"))).toEqual({ path, lacks: true, windows });
  const link = { ...phone, body: `<a href="/dish/%5Bid%5D/edit">Edit</a>` };
  expect(read(page(path, [link]))).toEqual({ path, lacks: true, windows });
  expect(read(page("/about", [phone], "What [id] means"))).toEqual({ path: "/about", windows });
});
it("the page for all other addresses knows those of the app", () => {
  expect(read(page(undefined, [phone]))).toEqual({
    ways: ["/", "/dish/[id]"],
    windows: [[0, {}]],
  });
});
it("compiles content-hashed choice deltas and indexes them by window without leaking <script>", () => {
  const empty = new Uint8Array();
  const outputs: Outputs = new Map([
    ["/assets/main-1.js", { contents: empty, begins: undefined, now: [], later: [] }],
    [
      "/assets/evening-1.js",
      { contents: empty, begins: "src/evening.ts", now: ["/assets/shared-1.js"], later: [] },
    ],
    ["/assets/shared-1.js", { contents: empty, begins: undefined, now: [], later: [] }],
  ]);
  const at = new Map([["src/evening.ts", "/assets/evening-1.js"]]);
  const extra = new Map<string, string>();
  const { compiled, extraTexts } = compileChoices(
    {
      keeps: { look: ["evening"], language: ["de"] },
      looks: [
        {
          when: { look: "evening" },
          widths: [0, 900],
          ground: ["#15101e", "#15101e", "dark"],
          lookFile: "src/evening.ts",
          fonts: [["Inter", "/assets/inter-1.woff2"]],
          look: "L2",
          sheets: [{ wide: 0, sizeCss: ".s{}", colorCss: ".c{}" }],
        },
      ],
      bodies: [
        {
          when: { language: "de" },
          widths: [0, 900],
          title: "Gerichte </script>",
          windows: [{ wide: 0, title: "Gerichte </script>", body: "<main>[id]</main>", views: {} }],
        },
      ],
    },
    [0, 900],
    "dinner",
    outputs,
    at,
    ["/assets/main-1.js"],
    extra,
  );
  expect([...extra.keys()].sort()).toEqual([
    expect.stringMatching(/^assets\/colors-\w+\.css$/),
    expect.stringMatching(/^assets\/first-\w+\.json$/),
    expect.stringMatching(/^assets\/look-\w+\.css$/),
  ]);
  const tag = saidOf(
    page("/dish/[id]", [phone, desk], "Dish"),
    ["/", "/dish/[id]"],
    compiled,
    extraTexts,
  );
  expect(tag).not.toContain("</script><");
  const parsed = JSON.parse(tag.replace(/^<script[^>]*>|<\/script>$/g, "")) as {
    app: string;
    lacks: boolean;
    files: string[];
    looks: unknown[];
    bodies: unknown[];
  };
  expect([parsed.app, parsed.lacks]).toEqual(["dinner", true]);
  expect(parsed.files).toEqual(
    expect.arrayContaining(["evening-1.js", "shared-1.js", "inter-1.woff2"]),
  );
  expect([parsed.looks.length, parsed.bodies.length]).toEqual([1, 1]);
});
