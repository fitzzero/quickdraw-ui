// What several boxes or pages have in common, for the editor. A change there changes all of them. Where they differ, one can
// still choose, and then they don't any more.
import { type About, aboutBox, type By, type Flagged, type Sized } from "#board/about";
import { changesFor, type Want } from "#board/adjust";
import type { Could } from "#board/become";
import { fit } from "#board/fit";
import { now } from "#board/follow";
import { type Laid, layPage } from "#board/lay";
import { isScreen, type Screen, SCREENS } from "#board/screens";
import { lookingAfter } from "#board/states";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";

/** One of them, and its page as it is right now. */
export interface One {
  readonly path: string;
  readonly laid: Laid;
}
/** How large all of them are in one direction. What isn't the same for all of them isn't there. */
export interface AllSized {
  readonly now: number | undefined;
  readonly by: By | undefined;
  /** Whatever could make each of them so large. */
  readonly could: readonly By[];
  /** How large the first one is. From there, a hand makes all of them larger or smaller. */
  readonly from: number;
}
/** A switch that each of them has. It's neither on nor off when they differ. */
export interface AllFlagged extends Omit<Flagged, "isOn"> {
  readonly isOn: boolean | undefined;
}
export interface AboutAll {
  /** What each of them could be. When none of these is on, they differ. */
  readonly kinds: readonly Could[];
  readonly sizes: readonly [wide: AllSized, high: AllSized];
  /** The screens that somebody draws for, when all of them are pages, and the one that all of them have. */
  readonly screens: readonly { readonly screen: Screen; readonly isOn: boolean }[];
  readonly flags: readonly AllFlagged[];
}

/** "4 pages", "3 boxes", or "2 pages and a sentence". What is on the board and no page is a part of the back end. */
export function countOf(laid: Laid | undefined, paths: readonly string[], words: number): string {
  const kindOf = (path: string): string => {
    const isPage = laid && entryAt(laid.tree, path)?.box.kind === "screen";
    return path.includes(".") ? "box" : isPage ? "page" : "part";
  };
  const kinds = paths.map(kindOf);
  const all = (["page", "part", "box"] as const).map(
    (word) => [word, kinds.filter((kind) => kind === word).length] as const,
  );
  const says = [...all, ["sentence", words] as const].flatMap(([word, count]) =>
    count === 0
      ? []
      : [count === 1 ? `a ${word}` : `${count} ${word}${word === "box" ? "es" : "s"}`],
  );
  return says.length < 2 ? says.join("") : `${says.slice(0, -1).join(", ")} and ${says.at(-1)}`;
}

/** Nothing comes back when one doesn't see one of them, or when there is none. */
export function aboutAll(all: readonly One[]): AboutAll | undefined {
  const each = all.flatMap(({ laid, path }) => aboutBox(laid, path) ?? []);
  const [first, ...others] = each;
  if (!first || each.length < all.length) {
    return undefined;
  }
  const isPage = each.every(({ box }) => box.kind === "screen");
  const screens = Object.keys(SCREENS) as readonly Screen[];
  return {
    kinds: first.kinds.flatMap((one): readonly Could[] => {
      const same = others.map(({ kinds }) => kinds.find(({ kind }) => kind === one.kind));
      const every = [one, ...same];
      const isOff = every.some((could) => could?.isOff === true);
      return same.includes(undefined)
        ? []
        : [{ ...one, isOn: every.every((could) => could?.isOn === true), isOff }];
    }),
    sizes: [sizeOf(each, 0), sizeOf(each, 1)],
    screens: isPage
      ? screens.map((screen) => ({ screen, isOn: each.every(({ box }) => isScreen(box, screen)) }))
      : [],
    flags: switchesOf(first).flatMap((one) => flagIn(each, one) ?? []),
  };
}
/** Whatever of one can be on or off. Whether its words are only an example stands beside those in the editor of one. */
const switchesOf = ({ example, flags, isSpoken }: About): readonly Flagged[] =>
  isSpoken && example ? [example, ...flags] : flags;
function sizeOf(each: readonly About[], way: 0 | 1): AllSized {
  const all = each.map(({ sizes }) => sizes[way]);
  const [first = { now: 0, by: "number", could: [] } satisfies Sized] = all;
  const isSame = all.every((one) => one.now === first.now);
  return {
    now: isSame ? first.now : undefined,
    by: all.every(({ by }) => by === first.by) ? first.by : undefined,
    // One types a number. So when theirs aren't the same, there is none to choose.
    could: first.could.filter(
      (by) => (by !== "number" || isSame) && all.every(({ could }) => could.includes(by)),
    ),
    from: first.now,
  };
}
/** Only one of them can lie on top at a time, or one wouldn't see the others. So there is no switch for that. */
function flagIn(each: readonly About[], one: Flagged): AllFlagged | undefined {
  const all = each.map((about) => switchesOf(about).find(({ flag }) => flag === one.flag));
  if (one.flag === "over" || all.includes(undefined)) {
    return undefined;
  }
  const isSame = all.every((other) => other?.isOn === one.isOn);
  return {
    ...{ ...one, isOn: isSame ? one.isOn : undefined },
    isOff: all.some((other) => other?.isOff === true),
  };
}

/** When one gets smaller, one beside it can get larger that takes the rest. So a size takes more than one round. */
const ROUNDS = 3;
/** Changes all of them, one after another: each in the drawing as it is by then. All of it is one stroke. */
export function changesForAll(all: readonly One[], want: Want): readonly Change[] {
  const flag = want.do === "flag" ? want.flag : undefined;
  const isOnIn = ({ laid, path }: One): boolean | undefined => {
    const about = flag && aboutBox(laid, path);
    return about && switchesOf(about).find((one) => one.flag === flag)?.isOn;
  };
  // One that is on for only some of them gets on for all of them.
  const isAll = all.every((one) => isOnIn(one) === true);
  const isAmongOthers = all.some(({ path }) => path.includes("."));
  const isExact = want.do === "size" && typeof want.to === "number";
  const rounds = isExact && isAmongOthers ? ROUNDS : 1;
  const done: Change[] = [];
  let here = all;
  for (let k = 0; k < all.length * rounds; k++) {
    const one = here[k % all.length];
    const isRight = !one || (flag !== undefined && isOnIn(one) === !isAll);
    const changes = isRight ? [] : changesFor(one.laid, one.path, want);
    if (one && changes.length > 0) {
      // The name that one of them gets can be that of another one already.
      const fitted = fit(one.laid.tree, changes);
      here = after(here, one, fitted);
      done.push(...fitted.changes);
    }
  }
  return done;
}
/** All of them, once this one has changed. Only its own page has to be laid out again, if there are others in it. */
function after(
  all: readonly One[],
  { laid, path }: One,
  { tree, moved, changes }: ReturnType<typeof fit>,
): readonly One[] {
  const page = pageOf(path);
  const next = path.includes(".")
    ? layPage(tree, now(page, moved), lookingAfter(laid.means, changes))
    : { ...laid, tree };
  return all.map((other) => ({
    path: now(other.path, moved),
    laid: pageOf(other.path) === page ? next : { ...other.laid, tree },
  }));
}
const pageOf = (path: string): string => path.split(".")[0] ?? path;
