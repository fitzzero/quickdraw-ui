// "Somewhere else": all places for a box that somebody has just drawn, the best one first. The board can get
// it wrong, and then the next one is mostly right.
import type { Landing, Last } from "#board/land";
import type { Change } from "#bones/act";
import { around, join } from "#bones/address";

/** The box that a hand has drawn right before, on this page, and when that was. */
export interface Before extends Last {
  readonly page: string;
  readonly when: number;
}
export interface Choice {
  /** The address of that box. All of this is only about that one, and only while it's selected. */
  readonly box: string;
  readonly landings: readonly Landing[];
  readonly at: number;
  /** The name that the box got since then. */
  readonly name?: string;
}
/** Nobody presses more often than that. */
const MOST = 5;
/** The few best places, without those that look the same. */
export function choiceOf(box: string, landings: readonly Landing[]): Choice {
  const seen = new Set<string>();
  const others = landings.filter(({ rect, box: to }) => {
    const key = [around(to), ...Object.values(rect).map((size) => Math.round(size / 4))].join();
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
  return { box, landings: others.slice(0, MOST), at: 0 };
}
export interface Next {
  readonly choice: Choice;
  /** What puts the box there, on the page as it was before. */
  readonly changes: readonly Change[];
  readonly box: string;
}
/** After the last place comes the first one again. */
export function nextOf(choice: Choice): Next | undefined {
  const { landings, name } = choice;
  const at = (choice.at + 1) % Math.max(1, landings.length);
  const landing = landings[at];
  if (!landing) {
    return undefined;
  }
  const { box, changes } = landing;
  return name === undefined
    ? { choice: { ...choice, at }, changes, box }
    : {
        choice: { ...choice, at },
        changes: [...changes, { do: "rename", box, name }],
        box: join(around(box), name),
      };
}
