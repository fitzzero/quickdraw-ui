// Something stands beside a box from now on, or beside several. They get a row together, or a column.
// Nobody drew that. It takes the place of what stood there before, and that goes into it.
import { around, join } from "#bones/address";
import type { Where } from "#bones/edit";
import type { Facts } from "#bones/tree";
import { again, loosen, shareOf, standsStill } from "#board/again";
import type { Draft } from "#board/draft";
import type { Names } from "#board/names";
import type { Pair } from "#board/pair";
import { end, other, type Rect, size, start, stretch } from "#board/rect";
import { emptyRow, goTheWay, handedOver, moveInto, placeOn, stateFrom } from "#board/row";
import { placeIn, type Slot, wholeAcross } from "#board/size";

/** Where something goes: into which box, to which place in there, and the room that it gets. */
export interface Spot {
  readonly path: string;
  readonly place: Where;
  readonly slot: Slot;
}
/** Writes down how they get their row, and says where in it the new one goes. */
export function makeRow(draft: Draft, pair: Pair, names: Names): Spot {
  const old = pair.run.length > 1 ? putAll(draft, pair, names) : putOne(draft, pair, names);
  const place = pair.isAfter ? { after: old } : { before: old };
  return { path: around(old), place, slot: pair.slot };
}

/** The new row stands where the first of them stood. */
const newRow = (draft: Draft, pair: Pair, names: Names): string =>
  draft.add(
    pair.home.path,
    { ...emptyRow(names, pair.slot.along), ...placeOf(pair) },
    { before: pair.run[0].path },
  );
function placeOf({ fit, home: { along, inner }, run }: Pair): Facts {
  const [first, ...more] = run;
  const state = stateFrom(first);
  if (fit === "whole") {
    return { rest: true, ...state };
  }
  if (fit === "wide") {
    return { ...wholeAcross(inner, other(along)), at: "middle", ...state };
  }
  if (fit === "middle" || more.length > 0) {
    return handedOver(run, along);
  }
  const at = first.cell.sits[along] === "end" && placeOn(first, along);
  return { ...(at && { at }), ...state };
}

/** One goes into the new row, or its box becomes that row. */
function putOne(draft: Draft, pair: Pair, names: Names): string {
  const { aim, home, isAll, isRest, slot, stand } = pair;
  const [kid] = pair.run;
  const says = again(kid, slot.along, stand, isRest);
  // What isn't true any more goes first, because it might not go with the new row.
  if (isAll) {
    draft.leave(kid.path, kid.box, says);
    goTheWay(draft, home, slot.along);
    draft.arrive(kid.path, kid.box, says);
    loosen(draft, aim, kid, kid.path, says);
    return kid.path;
  }
  // The row has its state from now on.
  const { onlyIn: _state, ...now } = says.now;
  draft.leave(kid.path, kid.box, { ...says, now });
  const path = draft.move(kid.path, newRow(draft, pair, names));
  draft.arrive(path, kid.box, { now });
  loosen(draft, aim, kid, path, says);
  return path;
}

/** Several stay together, in a box of their own. Whoever is as wide as all of them fills that. */
function putAll(draft: Draft, pair: Pair, names: Names): string {
  const { aim, home, run, isAll, isRest, stand } = pair;
  const { along: way, isEndless, canGrow } = pair.slot;
  const { along, gap, path } = home;
  const at = placeIn(way, stand.along, "fill");
  const box = {
    ...{ ...emptyRow(names, along), ...(isAll && stateFrom(run[0])) },
    ...(isRest ? { rest: true as const } : at && { at }),
  };
  const place = isAll ? { before: run[0].path } : undefined;
  const own = moveInto(draft, run, isAll ? path : newRow(draft, pair, names), box, place);
  const room: Slot = {
    ...{ along, gap, inner: ownRoom(pair), isTaken: false },
    canGrow: !isRest || isEndless === true,
  };
  // Where the row is as high as its room, one of them takes the rest of it.
  const takers = canGrow ? [] : shareOf(room, run, aim.slack).takers;
  for (const kid of run) {
    // Their state has gone to the box around them.
    const { onlyIn: _state, ...was } = kid.box;
    const isTaker = takers.includes(kid) || was.rest === true;
    const says = again({ ...kid, box: was }, along, standsStill(kid, room, aim.slack), isTaker);
    draft.settle(join(own, was.name), was, says);
  }
  if (isAll) {
    goTheWay(draft, home, way);
  }
  return own;
}
/** The room that they get in there together: as much as they need, or all that the new one leaves. */
function ownRoom({ aim: { rect }, picture, isAfter, isRest, slot }: Pair): Rect {
  const { inner, along: way, gap } = slot;
  if (!isRest) {
    return stretch(inner, way, start(picture, way), end(picture, way));
  }
  const [from, to, news] = [start(inner, way), end(inner, way), size(rect, way) + gap];
  return isAfter ? stretch(inner, way, from, to - news) : stretch(inner, way, from + news, to);
}
