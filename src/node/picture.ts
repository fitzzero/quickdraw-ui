// The first picture of a page in its HTML, so one sees it before any script runs. What a phone shows stands in the element with id="app". What
// wider windows show stands behind that, each in a `<template>`: a browser neither shows nor loads what is in there, and tells nobody of it.
// Lines in the head put the right one into its place (src/web/first.ts).
import { REST, SCRIPTS, valueOf } from "#node/again";
import { HEAD_ENDS, placeOf, withAt } from "#node/html";
import type { OnePage } from "#node/ways";
import { type First, FIRST_ID, HOME } from "#web/early";
import type { WrittenWindow } from "#web/pages/ahead";
import { lacksWord } from "#web/pages/address";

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
export function withPicture(html: string, windows: readonly WrittenWindow[]): string {
  const [first, ...wider] = windows;
  const home = first && homeIn(html);
  if (!home) {
    return html;
  }
  const { at, from, to, end } = home;
  const scripts = Array.from(html.slice(from, to).matchAll(SCRIPTS))
    .filter(([, rest]) => rest !== undefined)
    .map(([script]) => script);
  const others = wider.map(
    ({ wide, head, body }) => `\n<template data-wide="${wide}">${head}${body}</template>`,
  );
  const all = [
    ...[html.slice(0, at), withShown(html.slice(at, from)), first.body, ...scripts],
    ...[html.slice(to, end), ...others, html.slice(end)],
  ].join("");
  const ends = placeOf(html, HEAD_ENDS);
  // A page shows nothing before it has its style sheets, so they come first.
  return withAt(all, first.head, ends < 0 ? at : Math.min(at, ends));
}
/** What the lines in the head have to know about this page. `paths` are those of all pages. */
export function saidOf({ path, title = "", windows }: OnePage, paths: readonly string[]): string {
  const all = [title, ...windows.map(({ body }) => body)].join("\n");
  const first: First = {
    ways: path === undefined ? paths : undefined,
    path: path !== undefined && lacksWord(all, path) ? path : undefined,
    windows: windows.map(({ wide, views }) => [wide, views]),
  };
  const json = JSON.stringify(first).replaceAll("<", "\\u003c");
  return `<script id="${FIRST_ID}" type="application/json">${json}</script>`;
}
