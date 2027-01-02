// The HTML of each page of a finished app: its title, what it's about, all that one sees of it at first, the scripts and style sheets that it
// begins with, and a policy in front of them. So a browser shows it before any script runs, asks for everything at once, and only runs what
// belongs to the app.
import { aboutIn, siteIn, unpicturedIn, withAbout } from "#node/about";
import { NOT_FOUND } from "#node/answers";
import { appNameIn, type Environment } from "#node/found";
import { type Around, guarded, htmlOf, withLast, withTitle } from "#node/html";
import { fileFor } from "#node/lists";
import { laterThan, type Outputs, weigh, withImports } from "#node/outputs";
import { compileChoices, fontPreloadTag, saidOf, withPicture } from "#node/picture";
import type { OnePage } from "#node/ways";
import { prefixOf } from "#web/pages/device";

/** What they are made with. */
export interface Making extends Around {
  readonly outputs: Outputs;
  /** The lines that bring a page back that has come too early, and those that look after its first picture. */
  readonly again: string;
  readonly first: string;
  /** The paths of all pages. */
  readonly paths: readonly string[];
  /** It can say where the app stands. */
  readonly environment: Environment;
}
/** An HTML of the app's own says itself what it's called, and what it's about. */
export const ITSELF: Omit<OnePage, "path"> = {
  ...{ file: undefined, title: undefined, about: undefined, ground: undefined },
  ...{ windows: [], unknown: [] },
};

function needsForPage(page: OnePage, named: readonly string[], making: Making): readonly string[] {
  const { outputs, at } = making;
  const its = page.file === undefined ? undefined : at.get(page.file);
  const lookFile = page.defaultPreloads?.lookFile;
  const staticLook = lookFile === undefined ? undefined : at.get(lookFile);
  return withImports(outputs, [
    ...named,
    ...(its === undefined ? [] : [its]),
    ...(staticLook === undefined ? [] : [staticLook]),
  ]);
}

/** The HTML of this page, and the addresses of all that it begins with. `of` is a document of its own, or nothing for a page of the app. */
function finished(
  of: string,
  page: OnePage,
  making: Making,
  site: string | undefined,
  scope: string,
  extraAssets: Map<string, string>,
): { readonly text: string; readonly needs: readonly string[] } {
  const { outputs, at, again, first, paths } = making;
  const { title, ground = making.ground, windows, darkWindows, defaultPreloads, choices } = page;
  const text = htmlOf(of, { ...making, ground });
  const named = [...outputs.keys()].filter((address) => text.includes(`"${address}"`));
  const needs = needsForPage(page, named, making);
  const scriptLinks = needs.flatMap((address) =>
    named.includes(address) ? [] : `  <link rel="modulepreload" href="${address}" />\n  `,
  );
  const fontLinks = (defaultPreloads?.fonts ?? []).map(fontPreloadTag);
  const called = title === undefined ? text : withTitle(text, title);
  const told = of === "" ? withAbout(called, aboutIn(page, site)) : called;
  const whole = withLast(told, [...scriptLinks, ...fontLinks].join(""));
  const shown = withPicture(whole, windows, darkWindows);
  if (shown === whole) {
    return { text: guarded(shown, again, []), needs };
  }
  const built = choices
    ? compileChoices(
        choices,
        windows.map((w) => w.wide),
        scope,
        outputs,
        at,
        needs,
        extraAssets,
      )
    : undefined;
  const lines = [
    saidOf(page, paths, built?.compiled, built?.extraTexts),
    `<script>${first}</script>`,
  ];
  return { text: guarded(shown, again, lines), needs };
}

/** How large a page is, in KB as somebody downloads it. */
export interface Weight {
  /** Its path. The one that stands at all other addresses is `nowhere`, as in the app's code. */
  readonly page: string;
  /** What has to be there before it works, and what only comes behind that. */
  readonly first: number;
  readonly later: number;
}
export interface Htmls {
  /** All of them by the names of their files. */
  readonly files: ReadonlyMap<string, string>;
  /** Additional content-hashed assets (`.css` and `.json`) for device-kept first pictures. */
  readonly extraAssets: ReadonlyMap<string, string>;
  /** How large the pages of the app are. */
  readonly pages: readonly Weight[];
  /** What none of them can say. One line for each. */
  readonly doubts: readonly string[];
}
export function htmlsOf(pages: readonly OnePage[], making: Making): Htmls {
  const { outputs, at, found, environment, paths } = making;
  const { site, doubt } = siteIn(environment);
  const scope = appNameIn(found.folder) ?? prefixOf(paths);
  const files = new Map<string, string>();
  const extraAssets = new Map<string, string>();
  const others = [
    ...pages.flatMap(({ file }) => (file && at.get(file)) ?? []),
    ...pages.flatMap(({ choices }) =>
      (choices?.looks ?? []).flatMap(({ lookFile }) => (lookFile && at.get(lookFile)) ?? []),
    ),
  ];
  const weights = pages.map((page) => {
    const { text, needs } = finished("", page, making, site, scope, extraAssets);
    files.set(page.path === undefined ? NOT_FOUND : fileFor(page.path), text);
    const later = laterThan(outputs, needs, others);
    const [name, first] = [page.path ?? "nowhere", weigh(outputs, needs)];
    return { page: name, first, later: weigh(outputs, later) };
  });
  for (const { path, entry } of found.documents) {
    const file = fileFor(path);
    // Hosts send that one for each address that they don't have, and then it's the app that says what stands there.
    if (file !== NOT_FOUND || found.app === undefined) {
      files.set(file, finished(entry, { path, ...ITSELF }, making, site, scope, extraAssets).text);
    }
  }
  const doubts = [...(doubt === undefined ? [] : [doubt]), ...unpicturedIn(pages, site)];
  return { files, extraAssets, pages: weights, doubts };
}
/** With one page that needs more than that, there's nothing finished. A line for each of them says so. */
export function refuseHeavy(pages: readonly Weight[], atMost: number): void {
  // As somebody reads it, or they would see "80.0 KB, and 80 is the most".
  const heavy = pages.filter(({ first }) => Number(first.toFixed(1)) > atMost);
  if (heavy.length > 0) {
    const errors = heavy.map(({ page, first }) => ({
      text: `${page} needs ${first.toFixed(1)} KB before it works, and --at-most says ${atMost}`,
      location: null,
    }));
    throw Object.assign(new Error("Too large"), { errors });
  }
}
