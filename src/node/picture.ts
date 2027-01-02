// The first picture of a page in its HTML, so one sees it before any script runs. What a phone shows stands in the element with id="app". What
// wider windows show stands behind that, each in a `<template>`: a browser neither shows nor loads what is in there, and tells nobody of it.
// Lines in the head put the right one into its place (src/web/first.ts).
import { REST, SCRIPTS, valueOf } from "#node/again";
import { nameFor } from "#node/bundles";
import { MADE_IN } from "#node/found";
import { HEAD_ENDS, placeOf, withAt } from "#node/html";
import { type Outputs, withImports } from "#node/outputs";
import type { OnePage } from "#node/ways";
import { type ChoiceBody, type ChoiceLook, type First, FIRST_ID, HOME } from "#web/early";
import type { WrittenWindow } from "#web/pages/ahead";
import { lacksWord } from "#web/pages/address";
import type { PageChoices } from "#web/pages/choices";

/** Compiled choice tables ready for `#quickdraw-ui-first`. */
export interface CompiledChoices {
  readonly app?: string | undefined;
  readonly keeps?: Readonly<Record<string, readonly unknown[]>> | undefined;
  readonly files?: readonly string[] | undefined;
  readonly looks?: readonly ChoiceLook[] | undefined;
  readonly bodies?: readonly ChoiceBody[] | undefined;
}

/** Where an element begins in the HTML, where what stands in it does, and where both of them end. */
interface Place {
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly end: number;
}
/** A remark, or an element in which nothing else is one. Whichever begins first holds the other one. */
const DEAF = new RegExp(
  `<!--[\\s\\S]*?-->|(<(script|style|title|textarea)\\b${REST}>)[\\s\\S]*?(?=</\\2\\s*>)`,
  "gi",
);
/** The element that the pages stand in. Nothing, when nobody has written one, or not where it ends. */
function homeIn(html: string): Place | undefined {
  // Everything else stays at its place.
  const elements = html.replaceAll(
    DEAF,
    (all, start: string = "") => start + " ".repeat(all.length - start.length),
  );
  const all = elements.matchAll(new RegExp(`<([a-z][\\w-]*)(${REST})>`, "gi"));
  const [home] = [...all].filter(([, , rest = ""]) => valueOf("id", rest) === HOME);
  if (!home) {
    return undefined;
  }
  const [start, name] = home;
  const from = home.index + start.length;
  let deep = 1;
  for (const tag of elements
    .slice(from)
    .matchAll(new RegExp(`<(/?)${name}(?![\\w-])${REST}>`, "gi"))) {
    deep += tag[1] ? -1 : 1;
    if (deep === 0) {
      const to = from + tag.index;
      return { at: home.index, from, to, end: to + tag[0].length };
    }
  }
  return undefined;
}
/** With `still`, nothing in there glides to where it belongs. The page takes that away once it runs. */
const SHOWN = "qd still";
/** The start of an element, with these classes beside its own. */
function withShown(start: string): string {
  const own = valueOf("class", start);
  return own === undefined
    ? start.replace(/\s*\/?>$/, ` class="${SHOWN}">`)
    : start.replace(/\sclass\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/i, () => ` class="${own} ${SHOWN}"`);
}
/** The HTML of a page with all that one sees of it. Whatever stood in the place of that until now goes, but for its scripts. */
export function withPicture(
  html: string,
  windows: readonly WrittenWindow[],
  darkWindows: readonly WrittenWindow[] = [],
): string {
  const [first, ...wider] = windows;
  const home = first && homeIn(html);
  if (!home) {
    return html;
  }
  const { at, from, to, end } = home;
  const scripts = Array.from(html.slice(from, to).matchAll(SCRIPTS))
    .filter(([, rest]) => rest !== undefined)
    .map(([script]) => script);
  const others = [
    ...wider.map(
      ({ wide, head, body }) => `\n<template data-wide="${wide}">${head}${body}</template>`,
    ),
    ...darkWindows.map(
      ({ wide, head, body }) =>
        `\n<template data-wide="${wide}" data-dark>${head}${body}</template>`,
    ),
  ];
  const all = [
    ...[html.slice(0, at), withShown(html.slice(at, from)), first.body, ...scripts],
    ...[html.slice(to, end), ...others, html.slice(end)],
  ].join("");
  const ends = placeOf(html, HEAD_ENDS);
  // A page shows nothing before it has its style sheets, so they come first.
  return withAt(all, first.head, ends < 0 ? at : Math.min(at, ends));
}

const FONT_TYPES: Readonly<Record<string, string>> = {
  woff2: "font/woff2",
  woff: "font/woff",
  otf: "font/otf",
  ttf: "font/ttf",
};
export function fontPreloadTag(href: string): string {
  const ending = /\.([a-z0-9]+)(?:[?#]|$)/i.exec(href)?.[1]?.toLowerCase() ?? "";
  const mime = FONT_TYPES[ending];
  const typeAttr = mime ? ` type="${mime}"` : "";
  return `  <link rel="preload" href="${href}" as="font"${typeAttr} crossorigin />\n  `;
}

const assetName = (address: string): string =>
  address.startsWith(`/${MADE_IN}/`) ? address.slice(MADE_IN.length + 2) : address;

function compileOneLook(
  one: PageChoices["looks"][number],
  widths: readonly number[],
  outputs: Outputs,
  at: ReadonlyMap<string, string>,
  baseNeeds: readonly string[],
  indexFor: (fileName: string) => number,
  emitAsset: (prefix: string, ext: string, contents: string) => number,
): ChoiceLook {
  const lookEntry = one.lookFile === undefined ? undefined : at.get(one.lookFile);
  const scriptChunks =
    lookEntry === undefined
      ? []
      : withImports(outputs, [lookEntry]).filter((addr) => !baseNeeds.includes(addr));
  const scripts = scriptChunks.map((addr) => indexFor(assetName(addr)));
  const fonts = one.fonts.map(([family, addr]) => [family, indexFor(assetName(addr))] as const);
  const present = new Set(one.widths);
  const byWide = new Map(
    one.sheets.map(({ wide, sizeCss, colorCss }) => [
      wide,
      [
        sizeCss === undefined ? -1 : emitAsset("look", "css", sizeCss),
        colorCss === undefined ? -1 : emitAsset("colors", "css", colorCss),
      ] as const,
    ]),
  );
  const sheets = widths.map((w) =>
    present.has(w) ? (byWide.get(w) ?? ([-1, -1] as const)) : ([-2, -2] as const),
  );
  return [Object.entries(one.when), one.ground ?? null, scripts, fonts, one.look ?? null, sheets];
}

export function compileChoices(
  choices: PageChoices,
  widths: readonly number[],
  scope: string,
  outputs: Outputs,
  at: ReadonlyMap<string, string>,
  baseNeeds: readonly string[],
  extraAssets: Map<string, string>,
): { readonly compiled: CompiledChoices; readonly extraTexts: readonly string[] } {
  const files: string[] = [];
  const extraTexts: string[] = [];
  const indexFor = (fileName: string): number => {
    const existing = files.indexOf(fileName);
    if (existing >= 0) {
      return existing;
    }
    files.push(fileName);
    return files.length - 1;
  };
  const emitAsset = (prefix: string, ext: string, contents: string): number => {
    const fileName = `${prefix}-${nameFor(contents)}.${ext}`;
    extraAssets.set(`${MADE_IN}/${fileName}`, contents);
    return indexFor(fileName);
  };
  const looks = choices.looks.map((one) =>
    compileOneLook(one, widths, outputs, at, baseNeeds, indexFor, emitAsset),
  );
  const bodies: ChoiceBody[] = choices.bodies.map((one) => {
    if (one.title !== undefined) {
      extraTexts.push(one.title);
    }
    const present = new Set(one.widths);
    const byWide = new Map<number, number>();
    for (const { wide, title, body, views } of one.windows) {
      if (body !== undefined && views !== undefined) {
        extraTexts.push(body);
        const payload = JSON.stringify({ ...(title !== undefined && { title }), body, views });
        byWide.set(wide, emitAsset("first", "json", payload));
      }
    }
    const byWin = widths.map((w) => (present.has(w) ? (byWide.get(w) ?? -1) : -2));
    return [Object.entries(one.when), one.title ?? null, one.dark ? 1 : 0, byWin];
  });
  return {
    compiled: {
      ...((choices.hasScope || choices.keeps) && scope !== "" && { app: scope }),
      ...(choices.keeps && { keeps: choices.keeps }),
      ...(files.length > 0 && { files }),
      ...(looks.length > 0 && { looks }),
      ...(bodies.length > 0 && { bodies }),
    },
    extraTexts,
  };
}

function extraFields(compiled: CompiledChoices | undefined): Partial<First> {
  if (!compiled) {
    return {};
  }
  return {
    ...(compiled.app !== undefined && { app: compiled.app }),
    ...(compiled.keeps !== undefined && { keeps: compiled.keeps }),
    ...(compiled.files && compiled.files.length > 0 && { files: compiled.files }),
    ...(compiled.looks && compiled.looks.length > 0 && { looks: compiled.looks }),
    ...(compiled.bodies && compiled.bodies.length > 0 && { bodies: compiled.bodies }),
  };
}

/** What the lines in the head have to know about this page. `paths` are those of all pages. */
export function saidOf(
  page: OnePage,
  paths: readonly string[],
  compiled?: CompiledChoices,
  extraTexts: readonly string[] = [],
): string {
  const { path, title = "", windows, darkWindows = [] } = page;
  const all = [
    title,
    ...windows.map(({ body }) => body),
    ...darkWindows.map(({ body }) => body),
    ...extraTexts,
  ].join("\n");
  const first: First = {
    ...(path === undefined ? { ways: paths } : { path, lacks: lacksWord(all, path) || undefined }),
    windows: windows.map(({ wide, views }) => [wide, views]),
    ...extraFields(compiled),
  };
  const json = JSON.stringify(first).replaceAll("<", "\\u003c");
  return `<script id="${FIRST_ID}" type="application/json">${json}</script>`;
}
