// The style sheets of a page: its sizes, which always hold, and then what it's like by day and at night. A build writes them
// ahead, and the player does for a page that has none yet.
import type { Tree } from "#bones/tree";
import type { MarksKit } from "#engine/marks";
import { type Page, prepare } from "#engine/page";
import { inDark, larger } from "#skin/skin";
import { inLetters } from "#twin/ahead";
import { contrast } from "#twin/contrast";
import { colors, hands } from "#twin/colors";
import { sizes } from "#twin/css";

/** A style sheet of a page. Its element says `data-qd`, and `data-colors` as well when it only has colors: so `play` finds it. */
export interface Sheet {
  readonly rules: string;
  /** It only counts by day, or at night. Without this, always. */
  readonly when?: "day" | "night";
  /** It has nothing but colors, and is off while the engine draws. */
  readonly isColors?: true;
}

type Make<T> = (rules: string, when?: Sheet["when"], isColors?: true) => T;
/** The page at night, when its skin knows about that. */
export const nightOf = ({ screen, skin }: Page, drawing: Tree): Page | undefined =>
  skin.dark && prepare(drawing, screen, inDark(skin));
/** Writes the same for each side of a page. */
export const bothOf =
  <T>(page: Page, night: Page | undefined, make: Make<T>) =>
  (rulesOf: (side: Page) => string, isColors?: true): readonly T[] =>
    night
      ? [make(rulesOf(page), "day", isColors), make(rulesOf(night), "night", isColors)]
      : [make(rulesOf(page), undefined, isColors)];
const FORMATS: Readonly<Record<string, string>> = {
  otf: "opentype",
  ttf: "truetype",
  woff: "woff",
  woff2: "woff2",
};
const fontFaces = (fonts: Page["skin"]["fonts"]): string =>
  Object.entries(fonts ?? {})
    .map(([name, url]) => {
      const as = FORMATS[/\.(\w+)(?:[?#]|$)/.exec(url.toLowerCase())?.[1] ?? ""];
      return `@font-face{font-family:${JSON.stringify(name)};src:url(${JSON.stringify(url)})${as ? ` format("${as}")` : ""};font-weight:1 1000;font-display:block}\n`;
    })
    .join("");
/** The style sheets of a page: for the light, and for the dark when its skin knows about that. */
export function sheetsOf<T>(page: Page, drawing: Tree, make: Make<T>): readonly T[] {
  const night = nightOf(page, drawing);
  const both = bothOf(page, night, make);
  // Of what code draws, a page that a build wrote has one for each side.
  const other = (side: Page): string =>
    night ? `\n.by-${side === night ? "day" : "night"}{display:none}` : "";
  return [
    make(`${fontFaces(page.skin.fonts)}${sizes(page)}\n${contrast(page)}`),
    ...both((side) => hands(side) + other(side)),
    ...both(colors, true),
  ];
}
/** One of them as HTML. */
export const sheetHtml: Make<string> = (rules, when, isColors) => {
  const media = `media="${when === "day" ? "not all and " : ""}(prefers-color-scheme:dark)"`;
  return `<style data-qd${isColors ? " data-colors" : ""}${when ? ` ${media}` : ""}>\n${rules}\n</style>\n`;
};
/** On paper, no name stands where what lies behind the page wants it. */
const BEHIND = "\n@media print{.qd .on-screen{display:none}}";
/**
 * Those for a page that is there before its code. Nobody can ask yet how large somebody wants their letters, so they say that.
 * `hasBehind` says that code draws something behind it, and `kit` that some words on it stand out.
 */
export function sheetsAhead(
  page: Page,
  drawing: Tree,
  hasBehind: boolean,
  kit: MarksKit | undefined,
): readonly Sheet[] {
  const make: Make<Sheet> = (rules, when, isColors) => ({
    ...{ rules, ...(when && { when }), ...(isColors && { isColors }) },
  });
  const [first, ...others] = sheetsOf(page, drawing, make);
  const letters = inLetters(page, prepare(drawing, page.screen, larger(page.skin, 2)));
  return [
    { rules: `${first?.rules}\n${letters}${hasBehind ? BEHIND : ""}` },
    ...others,
    ...(kit?.sheets(page, nightOf(page, drawing), make) ?? []),
  ];
}
