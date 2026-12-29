// One chart for everything that changes over time. Time goes to the right, how much goes up, and the depth says what it belongs
// to. An app only gives its numbers. docs/charts.md has all that somebody can do with it.
import {
  type Given,
  type Lane,
  levelsOf,
  type Mark,
  MOMENT,
  type Reads,
  readsOf,
  timesOf,
  VALUE,
} from "#chart/given";
import { type Link, linkFor, type Shared } from "#chart/link";
import { Living } from "#chart/live";
import { ownFor } from "#chart/own";
import { shortened } from "#chart/room";
import { tableOf } from "#chart/table";
import { each } from "#draw/fill";
import type { Sketch } from "#engine/sketch";
import { KIT } from "#sketch/sketch";

/** What stands around a chart are boxes of the drawing, so a look says how they look. */
export interface Chart extends Sketch {
  /** The name of each lane at its end, for a box such as `Lane: button.many.placed`. */
  readonly names: ReturnType<typeof namesOf>;
  /** The times, the scale and what stands at the plane, for a box such as `Mark: text.many.placed`. */
  readonly marks: ReturnType<typeof marksOf>;
  /** What was measured at the moment that somebody reads. */
  readonly reads: Reads;
  /** For a button: to the front, or back into its depth. */
  readonly turn: () => void;
}
const namesOf = ({ lanes, view = {} }: Given, link: Link) =>
  each(lanes, nameOf, link.sharedFor(view));
const nameOf = ({ id, name }: Lane, { chosen, press }: Shared) => ({
  says: shortened(name),
  on: chosen === id,
  onPress: () => press(id),
});
const marksOf = (all: readonly Mark[], link: Link) => each(link.marksFor(all), saysOf);
const saysOf = ({ says }: Mark): string => says;

/** So large it is on most pages, in a tile and else. */
const [SMALL, LARGE] = [
  [180, 60],
  [820, 440],
] as const;
export function chart(given: Given): Chart {
  const { says, view = {}, isSmall = false } = given;
  const [own, link] = [ownFor(given), linkFor(given)];
  const [times, reads] = [timesOf(given, view), link.readsFor(readsOf(given, view))];
  const value = reads.lanes.find(({ id }) => id === view.chosen);
  const isRead = view.at !== undefined;
  const marks = [
    ...times,
    ...levelsOf(given),
    ...(isRead ? [{ id: MOMENT, says: reads.says }] : []),
    ...(isRead && value ? [{ id: VALUE, says: value.says }] : []),
  ];
  return {
    ...{ says, isUsed: !isSmall, usual: isSmall ? SMALL : LARGE, of: own, kit: KIT },
    table: () => tableOf(given, times),
    open: (wake) => new Living(own, wake ?? (() => undefined)),
    ...{ names: namesOf(given, link), marks: marksOf(marks, link), reads },
    turn: () => link.live?.turn(),
  };
}
