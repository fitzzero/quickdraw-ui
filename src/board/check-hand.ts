// What a hand does right now, as it comes from outside. `check.ts` has the same for strokes.
import {
  checkAddress,
  checkCoord,
  checkFreeText,
  checkId,
  checkList,
  checkPoint,
  isPlainArray,
  isPlainObject,
} from "#board/check-parts";
import type { Hand } from "#board/wire";

export const MAX_LINES = 20;

const HAND_DOES: Readonly<Record<NonNullable<Hand["does"]>, true>> = {
  draws: true,
  carries: true,
  types: true,
  looks: true,
  thinks: true,
  waits: true,
};

function checkDraft(value: unknown): string | undefined {
  if (!isPlainArray(value) || value.length !== 4) {
    return "draft must be [x, y, wide, high]";
  }
  for (let i = 0; i < 4; i++) {
    const bad = checkCoord(`draft[${i}]`, value[i]);
    if (bad !== undefined) {
      return bad;
    }
  }
  return (value[2] as number) >= 0 && (value[3] as number) >= 0
    ? undefined
    : "draft size can't be below 0";
}

/** In degrees. Whoever turns along with somebody goes no further than a board turns, whatever stands here. */
const checkTurn = (value: unknown): string | undefined =>
  isPlainArray(value) && value.length === 2
    ? (checkCoord("hand.turn[0]", value[0]) ?? checkCoord("hand.turn[1]", value[1]))
    : "hand.turn must be [above, left]";

/** Two points, and the words beside them. */
function checkSpan(value: unknown): string | undefined {
  if (!isPlainArray(value) || value.length < 4 || value.length > 5) {
    return "a line must be [x, y, toX, toY], and maybe its words";
  }
  const [from, to, says = ""] = [value.slice(0, 2), value.slice(2, 4), value[4]];
  return (
    checkPoint("line", from) ??
    checkPoint("line", to) ??
    // It can be only a length, without any words.
    (says === "" ? undefined : checkId("the words of a line", says))
  );
}

const HAND_CHECKS: {
  readonly [K in keyof Required<Hand>]: (value: unknown) => string | undefined;
} = {
  at: (v) => checkPoint("hand.at", v),
  on: (v) => checkAddress("hand.on", v, true),
  box: (v) => checkAddress("hand.box", v),
  does: (v) => (typeof v === "string" ? undefined : "hand.does must be a word"),
  draft: checkDraft,
  lines: (v) =>
    checkList(v, MAX_LINES, `lines must be a list of at most ${MAX_LINES} lines`, checkSpan),
  words: (v) => checkFreeText("hand.words", v),
  turn: checkTurn,
};

function checkHandInner(value: unknown): string | undefined {
  if (!isPlainObject(value)) {
    return "hand must be an object";
  }
  for (const key of Object.keys(value).filter(isOfHand)) {
    const why = HAND_CHECKS[key](value[key]);
    if (why !== undefined) {
      return why;
    }
  }
  return undefined;
}
const isOfHand = (key: string): key is keyof Hand => Object.hasOwn(HAND_CHECKS, key);

/**
 * What this version knows of a hand, or nothing when it isn't one. A newer page can say more, and nobody here can check
 * that, so nobody passes it on. A hand with nothing in it means that a page has gone. So one of which nothing is known only
 * looks.
 */
export function knownHand(hand: Hand): Hand | undefined {
  if (wrongHand(hand) !== undefined) {
    return undefined;
  }
  const all = Object.keys(hand);
  const known = all.filter(isOfHand).filter((key) => key !== "does" || isKnownDoing(hand.does));
  return known.length === 0 && all.length > 0
    ? { does: "looks" }
    : Object.fromEntries(known.map((key) => [key, hand[key]]));
}
const isKnownDoing = (does = ""): boolean => Object.hasOwn(HAND_DOES, does);

/**
 * Says what is wrong with an incoming hand, or nothing. `{}` means the page has gone. What only a newer version knows isn't
 * wrong. Never throws.
 */
export function wrongHand(value: unknown): string | undefined {
  try {
    return checkHandInner(value);
  } catch {
    return "hand could not be read";
  }
}
