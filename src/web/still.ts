// Nobody gets pushed. Whoever has scrolled down goes on seeing the same things at the same place, whatever
// comes, goes or gets another height above them. Browsers do that in their own ways, and not all of them
// do. So the style sheets switch it off, and this is the one rule for all.
import { outwards } from "#web/focus";

/** Rows, and the boxes that stand among them in what scrolls. */
const THINGS = ":scope>.in>*,.r>*";
/** Closer than this, two places are the same. */
const SAME = 0.01;

const topOf = (element: Element): number => element.getBoundingClientRect().top;

/**
 * Remembers what one sees in every box that is scrolled down. What comes back brings it to the same place
 * again. `went` has the rows that somebody put elsewhere in the meantime: nobody follows those.
 */
export function holdStill(root: HTMLElement): (went: ReadonlySet<Element>, zoom: number) => void {
  const views = [...root.querySelectorAll<HTMLElement>(".v")]
    // At the very top, one sees what comes in there.
    .filter(({ scrollTop }) => scrollTop > 0)
    .map((view) => ({ view, seen: seenIn(view) }));
  return (went, zoom) => {
    for (const { view, seen } of views) {
      const isStill = (thing: Element): boolean =>
        thing.isConnected && [...outwards(thing, view)].every((one) => !went.has(one));
      const [thing, before = 0] = seen.find(([one]) => isStill(one)) ?? [];
      const by = thing ? topOf(thing) - topOf(view) - before : 0;
      if (Math.abs(by) > SAME) {
        view.scrollTop += by / zoom;
      }
    }
  };
}
/**
 * What one sees in a box that scrolls, and how far each thing is from its top. The first that isn't cut off
 * there comes first. Last comes the one before it: it may be all that one sees.
 */
function seenIn(view: HTMLElement): readonly (readonly [Element, number])[] {
  const things = [...view.querySelectorAll(THINGS)].filter((one) => one.closest(".v") === view);
  const { top, height } = view.getBoundingClientRect();
  const placeOf = (at: number): number => topOf(things[at] as Element) - top;
  let [low, high] = [0, things.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    [low, high] = placeOf(middle) < 0 ? [middle + 1, high] : [low, middle];
  }
  const seen: (readonly [Element, number])[] = [];
  for (let at = low; at < things.length && placeOf(at) < height; at++) {
    seen.push([things[at] as Element, placeOf(at)]);
  }
  return low > 0 ? [...seen, [things[low - 1] as Element, placeOf(low - 1)]] : seen;
}
