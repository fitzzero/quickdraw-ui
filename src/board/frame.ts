// A box around some others, and one on top of the page.
import type { Sits, Way } from "#bones/place";
import type { Facts } from "#bones/tree";
import { Draft } from "#board/draft";
import type { Drawn, Try } from "#board/drawn";
import type { Home } from "#board/home";
import { type Kid, rectOf } from "#board/lay";
import { type Run, slotFor } from "#board/pair";
import { end, share, size, spanOf, start } from "#board/rect";
import { handedOver, moveInto } from "#board/row";
import { factsFor, inSteps, placeFor, sizeIn } from "#board/size";

/** Whether it was drawn over most of a box. Nobody who does that means a place beside it. */
export const isCovered = (drawn: Drawn, { rect }: Kid): boolean => share(rect, drawn.rect) > 0.6;

export function aroundSome(drawn: Drawn, home: Home): readonly Try[] {
  const { kids, along, path, cell } = home;
  const [first, ...more] = kids.filter((kid) => isCovered(drawn, kid));
  // Around everything that is in a box, there is a box already. Only a page is none.
  if (!first || (more.length + 1 === kids.length && cell.up >= 0)) {
    return [];
  }
  const run = [first, ...more] as const;
  const row = along === 0 && { row: true as const };
  const draft = new Draft();
  const box = { ...drawn.what, ...row, ...factsAround(drawn, home, run) };
  const to = moveInto(draft, run, path, box, { before: first.path });
  const extra = missing(drawn, run) * 2 - drawn.slack * 2;
  return [{ how: "around", changes: draft.changes, box: to, along, extra }];
}
function factsAround({ rect, slack }: Drawn, home: Home, run: Run): Facts {
  const { along, gap } = home;
  const own = factsFor(rect, slotFor(home, run), slack);
  const { at: _at, ...handed } = handedOver(run, along);
  const long = size(spanOf(run.map((kid) => kid.rect)), along);
  const filled = run.reduce((sum, kid) => sum + size(kid.rect, along) + gap, 0);
  if (long > filled + slack * 2) {
    // There is free room between them. Without its size, they would all move together.
    const { rest: _rest, ...others } = handed;
    return { ...own, ...others };
  }
  // As big as what is in it, that's what one means. Nobody draws that exactly.
  const { rest: _own, [along === 0 ? "wide" : "high"]: _size, at, ...others } = own;
  // No word means the middle of one direction and all of the other one.
  const isLost = handed.rest === true && at?.includes("middle") === true;
  return { ...others, ...(at && !isLost && { at }), ...handed };
}
/**
 * Whoever draws around something stays a bit away from it on all four sides, and does that for nothing
 * else. So this counts what is missing there.
 */
function missing({ rect }: Drawn, run: Run): number {
  const held = spanOf(run.map((kid) => kid.rect));
  const sides = ([0, 1] as const).flatMap((way) => [
    start(held, way) - start(rect, way),
    end(rect, way) - end(held, way),
  ]);
  return sides.reduce((sum, side) => sum + Math.max(0, 8 - side), 0);
}

/** Nothing ever has to move for that, so it would always win. That's why it costs something. */
export function onTop({ laid, rect, what }: Drawn): Try {
  const { page, part } = laid;
  const all = rectOf(part, 0);
  const isFull = (way: Way): boolean => size(rect, way) > size(all, way) * 0.9;
  const sitsIn = (way: Way): Sits => {
    const [before, after] = [start(rect, way) - start(all, way), end(all, way) - end(rect, way)];
    const isMiddle = Math.abs(before - after) < size(all, way) * 0.16;
    return isFull(way) ? "fill" : isMiddle ? "middle" : before < after ? "start" : "end";
  };
  const at = placeFor(sitsIn(0), sitsIn(1));
  const facts: Facts = {
    over: page.screen,
    ...(!isFull(0) && sizeIn(0, inSteps(rect.wide))),
    ...(!isFull(1) && sizeIn(1, inSteps(rect.high))),
    ...(at && { at }),
  };
  const draft = new Draft();
  const box = draft.add(page.screen, { ...what, ...facts });
  return { how: "on top", changes: draft.changes, box, along: 1, extra: 130 };
}
