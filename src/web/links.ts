// What somebody uses with a hand or a key is mostly a box. A link in a text is none: it stands in the words of one, and only those know
// what it does. So whoever asks for an element what code gave to it asks here.
import { type Hands, handsOf } from "#engine/given";
import type { Point } from "#web/dressed";
import { isCheck, isRange, outwards, PRESSED, strange, usedAt } from "#web/focus";
import type { Spot, Twin } from "#web/twin";
import { isLink, playerOf } from "#web/words";

export type { Hands as Given } from "#engine/given";

/** The box that an element is, or that it stands in. */
export function around(twin: Twin, element: Element | null): Spot | undefined {
  for (const one of outwards(element, twin.root)) {
    const spot = twin.boxAt(one);
    if (spot) {
      return spot;
    }
  }
  return undefined;
}
/** The box that an element is itself. Some fields stand one step inside of theirs. */
export const spotOf = (twin: Twin, element: Element): Spot | undefined =>
  isLink(element)
    ? undefined
    : (twin.boxAt(element) ??
      twin.boxAt(element.parentElement) ??
      (element.parentElement?.className === "in"
        ? twin.boxAt(element.parentElement.parentElement)
        : undefined));
/** The box in whose words a link stands, and who knows about those. */
function homeOf(
  twin: Twin,
  link: Element | undefined,
): readonly [Spot, ReturnType<typeof playerOf>] | undefined {
  const spot = link && isLink(link) ? around(twin, link) : undefined;
  const marks = spot?.part.marks[spot.at];
  return spot && marks && [spot, playerOf(marks)];
}
/** What code gives to a box or to a link right now, as one sees it on the page. */
export function givenTo(twin: Twin, element: Element): Hands | undefined {
  if (!element.isConnected) {
    return undefined;
  }
  const own = spotOf(twin, element);
  const [spot, player] = homeOf(twin, element) ?? [];
  return own || player
    ? handsOf(own ? twin.givenTo(own) : spot && player?.pressOf(twin, spot, element))
    : undefined;
}
/** Remembers which link a hand is on, or none. What comes back looks otherwise now: the texts of that one and of the last one. */
export function light(twin: Twin, element?: Element | null): readonly Spot[] {
  const [before, now] = [twin.lit, element && isLink(element) ? element : undefined];
  twin.lit = now;
  return (before === now ? [] : [before, now]).flatMap((link) => {
    const [spot, player] = homeOf(twin, link) ?? [];
    return spot && player?.hasLit(spot) ? [spot] : [];
  });
}

export const placeOf = (element: Element): Point => {
  const { left, top } = element.getBoundingClientRect();
  return [left, top];
};
export const far = ([x, y]: Point, [left, top]: Point): number => Math.hypot(x - left, y - top);
/** What a press on this element holds down. In a field, that's nothing. */
export function heldBy(element: Element | undefined): Element | undefined {
  const used = usedAt(element);
  return used && (used.matches(PRESSED) || isCheck(used) || isRange(used)) ? used : undefined;
}
/** What somebody presses by its label, with a press on this element. The browser itself presses that right after. */
export function labelledBy(element: Element): Element | undefined {
  const used = usedAt(element);
  return used?.contains(element) ? undefined : used;
}
/**
 * Whether this is still what somebody has used before. A row that says something else by now can be another one: on a new day, the first
 * one of a week is about another day.
 */
export function isAsBefore(element: Element): boolean {
  let row = element.closest(".r");
  const isOther = (box: Element): boolean =>
    strange.has(box) && box.closest(".r") === row && box.textContent !== strange.get(box);
  while (row) {
    if ([...row.querySelectorAll("*")].some(isOther)) {
      return false;
    }
    row = row.parentElement?.closest(".r") ?? null;
  }
  return element.isConnected;
}

export interface Down {
  readonly element: Element;
  readonly place: Point;
  readonly hand: Point;
}
const STILL = 10;
const HOVERED = "button:enabled,a,input,textarea,select,[data-press]";

export function pressedTarget(
  { target, detail, clientX, clientY }: MouseEvent,
  down: Down | undefined,
): Element | undefined {
  const { element, place, hand } = down ?? {};
  const isStill = detail > 0 && hand && far(hand, [clientX, clientY]) < STILL;
  const hasGone = element?.isConnected && place && far(place, placeOf(element)) >= 1;
  const pressed = isStill && hasGone ? element : target;
  const used = pressed instanceof Element ? usedAt(pressed) : undefined;
  return used?.contains(pressed as Element) && used.matches(PRESSED) ? used : undefined;
}

export function hoveredIn(
  root: HTMLElement,
  target: EventTarget | null,
  held: Element | undefined,
): readonly Element[] {
  const isIt = (one: Element): boolean => !held || one.contains(held) || one === usedAt(held);
  const inside = target instanceof Element ? [...outwards(target, root)] : [];
  const all = new Set([usedAt(inside[0]) ?? [], inside].flat());
  return [...all].filter((element) => element.matches(HOVERED) && isIt(element));
}
