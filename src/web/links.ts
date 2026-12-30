// What somebody uses with a hand or a key is mostly a box. A link in a text is none: it stands in the words of one, and only those know
// what it does. So whoever asks for an element what code gave to it asks here.
import { type Hands, handsOf } from "#engine/given";
import { outwards } from "#web/focus";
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
  isLink(element) ? undefined : (twin.boxAt(element) ?? twin.boxAt(element.parentElement));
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
