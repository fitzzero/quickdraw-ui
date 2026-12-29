// What a scene on a page is made of, and whether another one shows the same. An app makes its scene anew for every picture, and most
// of them are only the same once more.
import type { Id } from "#engine/list";
import type { SceneOptions } from "#scene/given";

export interface Own {
  readonly given: SceneOptions;
  /** The same with every number as an app has said it, also when it's none. */
  readonly asked: SceneOptions;
  /** The one on the page, once there is one. */
  live?: { readonly turn: () => void; readonly press: (id: Id) => void };
}
/** All that were made here. Other sketches are made of something else. */
const OWN = new WeakSet<object>();
export function ownFor(asked: SceneOptions, given = asked): Own {
  const own: Own = { given, asked };
  OWN.add(own);
  return own;
}
export const isOwn = (of: object): of is Own => OWN.has(of);

/** Whether two of these say the same. They are plain data: numbers, words, and lists and objects of those. */
function isAlike(one: unknown, other: unknown): boolean {
  if (one === other) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || !one || !other) {
    return false;
  }
  const [names, others] = [Object.keys(one), Object.keys(other)];
  return (
    names.length === others.length &&
    names.every((name) => isAlike(one[name as keyof typeof one], other[name as keyof typeof other]))
  );
}
/** Whether there is something else in the scene now. */
export const hasOtherThings = (one: SceneOptions, other: SceneOptions): boolean =>
  one.most !== other.most ||
  one.grows !== other.grows ||
  !isAlike(one.things, other.things) ||
  !isAlike(one.plots, other.plots);
/** Whether one sees something else, though everything stands where it did. */
export const looksOther = (one: SceneOptions, other: SceneOptions): boolean =>
  one.chosen !== other.chosen ||
  one.named !== other.named ||
  one.within !== other.within ||
  one.canTurn !== other.canTurn ||
  one.draw !== other.draw ||
  !isAlike(one.stand, other.stand);
