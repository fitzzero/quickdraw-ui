// The HTML of each page of a finished app: its title, all scripts and style sheets that it begins with, and a policy in front of them. So a
// browser asks for everything at once, and only runs what belongs to the app.
import { NOT_FOUND } from "#node/answers";
import { type Around, guarded, htmlOf, withLast, withTitle } from "#node/html";
import { fileFor } from "#node/lists";
import { laterThan, type Outputs, weigh, withImports } from "#node/outputs";
import type { OnePage } from "#node/ways";

/** What they are made with. */
export interface Making extends Around {
  readonly outputs: Outputs;
  /** The lines that bring a page back that has come too early. */
  readonly again: string;
}
/** An HTML of the app's own says itself what it's called. */
export const ITSELF = { file: undefined, title: undefined };
/** The HTML of this page, and the addresses of all that it begins with. `of` is a document of its own, or nothing for a page of the app. */
function finished(
  of: string,
  { file, title }: Pick<OnePage, "file" | "title">,
  making: Making,
): { readonly text: string; readonly needs: readonly string[] } {
  const { outputs, at, again } = making;
  const text = htmlOf(of, making);
  const named = [...outputs.keys()].filter((address) => text.includes(`"${address}"`));
  const its = file === undefined ? undefined : at.get(file);
  const needs = withImports(outputs, its === undefined ? named : [...named, its]);
  const links = needs.flatMap((address) =>
    named.includes(address) ? [] : `  <link rel="modulepreload" href="${address}" />\n  `,
  );
  const called = title === undefined ? text : withTitle(text, title);
  return { text: guarded(withLast(called, links.join("")), again), needs };
}

/** How large a page is, in KB as somebody downloads it. */
export interface Weight {
  /** Its path. The one that stands at all other addresses is `nowhere`, as in the app's code. */
  readonly page: string;
  /** What has to be there before it works, and what only comes behind that. */
  readonly first: number;
  readonly later: number;
}
/** All of them by the names of their files, and how large the pages of the app are. */
export function htmlsOf(
  pages: readonly OnePage[],
  making: Making,
): { readonly files: Map<string, string | Uint8Array>; readonly pages: readonly Weight[] } {
  const { outputs, at, found } = making;
  const files = new Map<string, string | Uint8Array>();
  const others = pages.flatMap(({ file }) => (file && at.get(file)) ?? []);
  const weights = pages.map((page) => {
    const { text, needs } = finished("", page, making);
    files.set(page.path === undefined ? NOT_FOUND : fileFor(page.path), text);
    const later = laterThan(outputs, needs, others);
    const [name, first] = [page.path ?? "nowhere", weigh(outputs, needs)];
    return { page: name, first, later: weigh(outputs, later) };
  });
  for (const { path, entry } of found.documents) {
    const file = fileFor(path);
    // Hosts send that one for each address that they don't have, and then it's the app that says what stands there.
    if (file !== NOT_FOUND || found.app === undefined) {
      files.set(file, finished(entry, ITSELF, making).text);
    }
  }
  return { files, pages: weights };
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
