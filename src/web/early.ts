// Somebody can be quicker than the script of a page. When a build has written that page into its HTML, they see it at once, and scroll, type
// and press there. Whatever a browser does by itself stays. All else, a few lines in the HTML write down (first.ts), and the page does it as
// soon as it runs (`catchUp` in hands.ts).
import type { Scrollers } from "#web/names";

/** The first picture of an app stands in the element with this id. */
export const HOME = "app";
/** And in one with this id stands what a build says about it. */
export const FIRST_ID = "quickdraw-ui-first";
/** Which values in `keeps` (and `"here"` for `here.isDark`) lead to a pre-rendered choice. */
export type ChoiceWhen = Readonly<Record<string, unknown>>;
export type ChoiceWhenPairs = readonly (readonly [key: string, value: unknown])[];
/** How a chosen look differs from the one in the HTML, as positional data indexed by window index and `First.files`. */
export type ChoiceLook = readonly [
  when: ChoiceWhenPairs,
  ground: readonly [day: string, night: string, scheme: string] | null,
  scripts: readonly number[],
  fonts: readonly (readonly [family: string, file: number])[],
  look: string | null,
  sheets: readonly (readonly [size: number, colors: number])[],
];
/** How a chosen body or title differs from the one in the HTML, as positional data indexed by window index and `First.files`. */
export type ChoiceBody = readonly [
  when: ChoiceWhenPairs,
  title: string | null,
  dark: 0 | 1,
  files: readonly number[],
];
export interface First {
  /** The path of this page. A host can send it for another address as well, and then nobody sees it. */
  readonly path?: string | undefined;
  /** One would still read the name of a word of that there: "[id]". */
  readonly lacks?: boolean | undefined;
  /**
   * The paths of all pages. They only stand in the HTML that many hosts send for each address that they don't have. The app can know that
   * address all the same, and then this isn't its page.
   */
  readonly ways?: readonly string[] | undefined;
  /** What scrolls, for each window that has a picture of its own. The narrowest one comes first. */
  readonly windows: readonly (readonly [wide: number, scrollers: Scrollers])[];
  /** Scope for `localStorage` keys: the app's name in package.json, or the folder that all of its addresses share. */
  readonly app?: string | undefined;
  /** Which values each kept key may take. */
  readonly keeps?: Readonly<Record<string, readonly unknown[]>> | undefined;
  /** File names under `/assets/` referenced by `looks` and `bodies`. */
  readonly files?: readonly string[] | undefined;
  readonly looks?: readonly ChoiceLook[] | undefined;
  readonly bodies?: readonly ChoiceBody[] | undefined;
}

/** What somebody has done on a page before anybody has listened. */
export interface Early {
  /** They have pressed something, or a key. */
  hasActed: boolean;
  /** Set when a chosen body file failed to load, so the HTML still holds the initial unchosen body. */
  isInitial?: boolean | undefined;
  /**
   * What they have done something with, in that order: typed or chosen something there, or pressed it, and then whether that was with a key.
   * In a field, that's Enter. Each stands in here once: whoever sees nothing happen presses again, and doesn't mean it twice.
   */
  readonly used: Map<Element, boolean | undefined>;
  /** From here on, the page hears of everything itself. */
  readonly end: () => void;
}
const all = globalThis as { quickdrawEarly?: Early | undefined };
/** Only for the element that a build has written a page into. In any other one, nobody could do anything so early. */
export const earlyOn = ({ id }: Element): Early | undefined =>
  id === HOME ? all.quickdrawEarly : undefined;
export function writeDown(early: Early): void {
  all.quickdrawEarly = early;
}
/** Whoever takes it does all of that now, and nobody does it once more. */
export function takeEarly(root: Element): Early | undefined {
  const early = earlyOn(root);
  if (early) {
    all.quickdrawEarly = undefined;
    early.end();
  }
  return early;
}
/** Fields in which something stands that code hasn't heard of yet. Until it has, nobody writes into them. */
export const unheard = new WeakSet<Element>();
/** The boxes that said something else in the HTML than code does when it comes, each with that. */
export const strange = new WeakMap<Element, string | null>();
