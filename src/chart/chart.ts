// One chart for everything that changes over time. Time goes to the right, how much goes up, and the depth says what it belongs
// to. An app only gives its numbers. docs/charts.md has all that somebody can do with it.
import {
  type ChartOptions,
  levelsOf,
  type Mark,
  MOMENT,
  nthOf,
  type Reads,
  readsOf,
  soundOf,
  timesOf,
  VALUE,
} from "#chart/given";
import { Living } from "#chart/live";
import { type Own, ownFor } from "#chart/own";
import { shortened } from "#chart/room";
import { tableOf } from "#chart/table";
import { each } from "#draw/fill";
import type { Id } from "#engine/list";
import { closed, type Sketch } from "#engine/sketch";
import { itemsOf, same } from "#sketch/same";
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
const namesOf = ({ lanes, view = {} }: ChartOptions, own: Own) =>
  each(
    itemsOf(lanes),
    ({ id, name }, chosen: Id | undefined) => ({
      ...{ says: shortened(name), on: chosen === id },
      // A row only runs when it says something else. So it may be an older chart that has made it, and all of them know who is there.
      onPress: () => own.live?.press(id),
    }),
    view.chosen,
  );
const marksOf = (all: readonly Mark[]) =>
  each(
    all.map(({ id, says }) => same({ id, says })),
    saysOf,
  );
const saysOf = ({ says }: Mark): string => says;
/** The same objects as long as they say the same, because an app shows them in rows of its own. */
const keptOf = (reads: Reads): Reads =>
  same({ ...reads, lanes: reads.lanes.map(same), whole: same(reads.whole) });

/** So large it is on most pages, in a tile and else. */
const [SMALL, LARGE] = [
  [180, 60],
  [820, 440],
] as const;
export function chart(asked: ChartOptions): Chart {
  const given = soundOf(asked);
  const { says, view = {}, isSmall = false } = given;
  const own = ownFor(asked, given);
  const [times, reads] = [timesOf(given, view), keptOf(readsOf(given, view))];
  const value = reads.lanes.find(({ id }) => id === view.chosen);
  const isRead = nthOf(given, view) !== undefined;
  const marks = [
    ...times,
    ...levelsOf(given),
    ...(isRead ? [{ id: MOMENT, says: reads.says }] : []),
    ...(isRead && value ? [{ id: VALUE, says: value.says }] : []),
  ];
  return closed({
    ...{ says, isUsed: !isSmall, usual: isSmall ? SMALL : LARGE, of: own, kit: KIT },
    table: () => tableOf(given, times),
    open: (wake?: () => void) => new Living(own, wake ?? (() => undefined)),
    ...{ names: namesOf(given, own), marks: marksOf(marks), reads },
    turn: () => own.live?.turn(),
  });
}
