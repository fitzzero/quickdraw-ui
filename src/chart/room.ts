// The words around a chart are boxes of the drawing. This asks how large they are, leaves room for them, and brings each of them
// to its place.
import type { Composed, Now } from "#chart/compose";
import { type ChartOptions, levelsOf, type Tick, timesOf, type ChartView } from "#chart/given";
import type { Around, Size } from "#chart/stage";
import { type Asked, type Label, marksFor, namesFor } from "#chart/words";
import type { Id } from "#engine/list";
import type { SketchRoom } from "#engine/sketch";

/** What the boxes of its words are called, unless an app says something else. */
const NAMES = { lane: "Lane", mark: "Mark" } as const;
/** So wide are the letters of most fonts at 13 pixels: narrow ones, wide ones, digits, those of many other languages, and all else. */
const WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[iljtfrI.,:;'|! ]/, 4],
  [/[mwMW@%]/, 10.5],
  [/[0-9]/, 7.7],
  [/[A-Z]/, 8.6],
  [/[\u1100-\uffff]/, 13],
];
const [USUAL, AROUND, LINE] = [7, 16, 18];
/** Without the engine, nobody knows how large a word is. This is about right for most looks. */
function guessed(says: string): Size {
  const widths = [...says].map(
    (letter) => WIDTHS.find(([sort]) => sort.test(letter))?.[1] ?? USUAL,
  );
  return { wide: widths.reduce((sum, one) => sum + one, AROUND), high: LINE };
}
type Asks = Pick<SketchRoom, "sizeOf">;
function sizesIn(
  { words = {} }: ChartOptions,
  { sizeOf }: Asks,
): (box: Label["box"], id: Id) => Size | undefined {
  return (box, id) => sizeOf(words[box] ?? NAMES[box], id);
}
/** So much room is there at least between a word and the edge of the chart, and so much a name needs beside its line. */
const [EDGE, BESIDE] = [4, 18];
/** So much of its width belongs to the chart itself. With large letters on a phone, its words would take all of it. */
const OWN = 0.5;
/** Where there's no room for all words, the names that are too long give way first, and the scale after them. */
export function edgesFor(
  given: ChartOptions,
  view: ChartView,
  room: Asks & Pick<SketchRoom, "wide">,
): Around {
  if (given.isSmall) {
    const none = { wall: 0, half: 0, named: new Set<Id>(), hasScale: false };
    return { left: 0, right: 5, top: 6, bottom: 1, ...none };
  }
  const known = sizesIn(given, room);
  const sizeOf = (box: Label["box"], id: Id, says: string): Size => {
    const [one, other = one] = [guessed(says), known(box, id)];
    return { wide: Math.max(one.wide, other.wide), high: Math.max(one.high, other.high) };
  };
  const largest = (all: readonly Pick<Tick, "id" | "says">[]): Size => {
    const sizes = all.map(({ id, says }) => sizeOf("mark", id, says));
    return {
      wide: Math.max(0, ...sizes.map(({ wide }) => wide)),
      high: Math.max(LINE, ...sizes.map(({ high }) => high)),
    };
  };
  const [levels, times] = [largest(levelsOf(given)), largest(timesOf(given, view))];
  const [scale, half, most] = [levels.wide + 10 + EDGE, times.wide / 2 + EDGE, room.wide * OWN];
  // Half of the last time stands on the other side, whatever else there is.
  const hasScale = Math.max(scale, half) + half <= most;
  const left = hasScale ? Math.max(scale, half) : half;
  const names = given.lanes
    .map(({ id, name }) => ({ id, wide: sizeOf("lane", id, shortened(name)).wide + BESIDE + EDGE }))
    .filter(({ wide }) => left + wide <= most);
  return {
    ...{ left, right: Math.max(half, ...names.map(({ wide }) => wide)) },
    ...{ top: times.high + 9 + EDGE, bottom: times.high + 6 + EDGE },
    ...{ wall: hasScale ? scale : 0, half, hasScale, named: new Set(names.map(({ id }) => id)) },
  };
}
/** Beside a lane there's only so much room for its name. */
const LETTERS = 18;
export function shortened(name: string): string {
  const letters = [...name];
  return letters.length > LETTERS
    ? `${letters
        .slice(0, LETTERS - 1)
        .join("")
        .trimEnd()}…`
    : name;
}
/** Brings all words to their places. Says by how much each name stands above the end of its line. */
export function placeWords(
  { scene, camera, isOwn }: Composed,
  { given, view, size, edges }: Now,
  room: Pick<SketchRoom, "sizeOf" | "place">,
): readonly number[] {
  if (given.isSmall) {
    return [];
  }
  const [known, times, levels] = [sizesIn(given, room), timesOf(given, view), levelsOf(given)];
  const all = {
    mark: new Map([...times, ...levels].map(({ id, says }): [Id, string] => [id, says])),
    lane: new Map(given.lanes.map(({ id, name }): [Id, string] => [id, shortened(name)])),
  };
  const sizeOf: Asked["sizeOf"] = (box, id) =>
    known(box, id) ?? guessed(all[box].get(id) ?? "00:00");
  const [from, to] = scene.side.lines.window;
  const shown = scene.side.given;
  const placed = times.flatMap((tick): readonly Tick[] => {
    const part = ((tick.at - shown.from) / shown.step - from) / (to - from || 1);
    return part >= -1e-6 && part <= 1 + 1e-6
      ? [{ ...tick, at: (part - 0.5) * scene.stage.wide }]
      : [];
  });
  const asked: Asked = {
    scene,
    camera,
    size,
    edges,
    sizeOf,
    times: placed,
    levels,
    hasNames: isOwn,
  };
  const { labels, lifts } = namesFor(asked);
  const { words = {} } = given;
  for (const { id, box, at, from: side, much } of [...labels, ...marksFor(asked, labels)]) {
    room.place(words[box] ?? NAMES[box], at, { id, from: side, much });
  }
  return lifts;
}
