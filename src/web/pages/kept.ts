// What the browser keeps with an address: for as long as its tab is there, also when somebody loads the page again, and after a new
// version of the app. Others can keep things of their own in there, such as a board.
import type { PagePlace } from "#web/place";

/** What we keep with an address. A small script in the HTML can read `at`, before any code of the app has come. */
export interface Kept {
  readonly id: string;
  /** The address of the page before this one, and so many entries back it is. Each step on this page is one more. */
  readonly from: string | undefined;
  readonly out: number;
  /** Where somebody was on the page when they were there last. */
  readonly at?: PagePlace | undefined;
  /** Where this entry stands in the tab's history, so a failed Back can step straight back here. */
  readonly spot?: number | undefined;
}
/** How somebody comes to a page: the browser is there already, or they go there, or that's in the place of the one they are on. */
export type Coming = "is there" | "goes" | "replaces";

const OURS = "quickdraw-page";

/** A relative address that `pushState`, `replaceState`, `fetch` or `location` won't read as a scheme-relative host. */
export const historyUrlOf = (target: string): string =>
  target.startsWith("//") ? `/.${target}` : target;
/** The path, query and hash of an address, without scheme, credentials or host. */
export function relativeOf(href: string): string {
  const { pathname, search, hash } = new URL(historyUrlOf(href), "http://a");
  return pathname + search + hash;
}

const stateNow = (): Readonly<Record<string, unknown>> => {
  const state: unknown = history.state;
  return typeof state === "object" && state !== null ? { ...state } : {};
};
const oursNow = (): { readonly [Name in keyof Kept | "tries"]?: unknown } =>
  Object(stateNow()[OURS]);

/** What we have kept there. Another version of the app may have written that, so whatever isn't sound counts as nothing of ours. */
export function keptNow(): Kept | undefined {
  const { id, from, out, at, spot } = oursNow();
  const isInt = Number.isInteger;
  const isSound =
    typeof id === "string" &&
    (from === undefined || typeof from === "string") &&
    isInt(out) &&
    (out as number) > 0 &&
    (spot === undefined || isInt(spot));
  return isSound ? ({ id, from, out, at, ...(spot !== undefined && { spot }) } as Kept) : undefined;
}
/** So often the page has loaded itself again, because its code hasn't come. Once it's there, nobody keeps that any more. */
export const triesNow = (): number => Number(oursNow().tries) || 0;

const NOWHERE = { from: undefined, out: 1 };
/** An entry that is new, so many steps after this one on its page. Two are never called the same, also after a reload. */
export const newKept = ({ from, out }: Pick<Kept, "from" | "out"> = NOWHERE, steps = 0): Kept => ({
  id: String(Math.random()),
  from,
  out: out + steps,
});
/** Keeps this with an address, and says whether the browser has taken it. */
export function keepAt(
  href: string,
  kept: Kept & { readonly tries?: number },
  coming: Coming = "is there",
): boolean {
  // What others keep there is about the page that is there. On another one, a board would think that it still lies over all of it.
  const others = coming === "is there" ? stateNow() : {};
  const target = relativeOf(href);
  try {
    history[coming === "goes" ? "pushState" : "replaceState"](
      { ...others, [OURS]: kept },
      "",
      historyUrlOf(target),
    );
  } catch {
    // That was too often. Safari says so, and Chrome only leaves it. Both take some again after a while.
  }
  return relativeOf(location.href) === target && keptNow()?.id === kept.id;
}
