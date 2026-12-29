// What a chart on a page is made of, and whether another one shows the same. An app makes its chart anew for every picture, and
// most of them are only the same once more.
import type { ChartOptions } from "#chart/given";
import type { Id } from "#engine/list";

/** What somebody can do with the one on the page. */
export interface Hand {
  readonly press: (id: Id) => void;
  readonly turn: () => void;
}
export interface Own {
  readonly given: ChartOptions;
  /** The same with every number as an app has said it, also when it's none. */
  readonly asked: ChartOptions;
  /** The one on the page, once there is one. */
  live?: Hand;
}
/** All that were made here. Other sketches are made of something else. */
const OWN = new WeakSet<object>();
export function ownFor(asked: ChartOptions, given = asked): Own {
  const own: Own = { given, asked };
  OWN.add(own);
  return own;
}
export const isOwn = (of: object): of is Own => OWN.has(of);

export function isSameRow(one: readonly unknown[] = [], other: readonly unknown[] = []): boolean {
  return (
    one === other || (one.length === other.length && one.every((value, k) => value === other[k]))
  );
}
/** An app can make its numbers anew for every picture. Only when one of them is different, the lines are. */
export function hasSameNumbers(one: ChartOptions, other: ChartOptions): boolean {
  const [before, now] = [one.usual ?? [], other.usual ?? []];
  return (
    one.from === other.from &&
    one.step === other.step &&
    one.lanes.length === other.lanes.length &&
    one.lanes.every((lane, k) => {
      const { id, name, kind, of } = other.lanes[k] ?? {};
      return (
        lane.id === id && lane.name === name && lane.kind === kind && isSameRow(lane.of, of ?? [])
      );
    }) &&
    before.length === now.length &&
    before.every((row, k) => isSameRow(row, now[k]))
  );
}
/** Whether one sees something else, though all numbers are the same. */
export function looksOther(one: ChartOptions, other: ChartOptions): boolean {
  const [before, now] = [one.view ?? {}, other.view ?? {}];
  return (
    one.most !== other.most ||
    one.depth !== other.depth ||
    before.at !== now.at ||
    before.chosen !== now.chosen ||
    before.isFront !== now.isFront ||
    before.last !== now.last ||
    !isSameRow(before.window, now.window) ||
    !isSameRow(one.path, other.path)
  );
}
