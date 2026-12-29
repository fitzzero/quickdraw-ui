// Made-up numbers: how many messages an hour went through a chat app, in steps of five minutes, for seven days. They're the same
// each time, because nothing in here asks a clock or chance.
import type { Lane, Series } from "@fitzzero/quickdraw-ui/chart";

const [STEP, COUNT] = [300, 289];
/** All of it begins at seven in the evening, counted from midnight, and ends a day later. */
export const TIME = { from: 19 * 3600, step: STEP } as const;
/** The most that the server can take. */
export const MOST = 80;

const dice = (seed: number): number => {
  const mixed = Math.sin(seed * 12.9898 + 4.1) * 43_758.5453;
  return mixed - Math.floor(mixed);
};
/** More and then less again, around an hour of the day. */
type Wave = readonly [hour: number, wide: number, high: number];
interface Person {
  readonly id: string;
  readonly name: string;
  readonly base: number;
  readonly waves: readonly Wave[];
}
interface Kind {
  readonly id: string;
  readonly name: string;
  readonly who: readonly Person[];
}
const KINDS: readonly Kind[] = [
  {
    ...{ id: "words", name: "Words" },
    who: [
      {
        id: "ada",
        name: "Ada",
        base: 1.2,
        waves: [
          [21, 0.8, 11],
          [32, 1.3, 7],
          [38.5, 1.6, 15],
        ],
      },
      {
        id: "ben",
        name: "Ben",
        base: 0.8,
        waves: [
          [23.2, 0.7, 8],
          [37.6, 1.1, 9],
        ],
      },
      {
        id: "cleo",
        name: "Cleo",
        base: 0.6,
        waves: [
          [20.4, 0.9, 5],
          [33.5, 2, 4],
          [41, 1.2, 6],
        ],
      },
    ],
  },
  {
    ...{ id: "photos", name: "Photos" },
    who: [
      {
        id: "dan",
        name: "Dan",
        base: 0.3,
        waves: [
          [24, 2.2, 7],
          [36, 2.6, 5],
        ],
      },
      {
        id: "eva",
        name: "Eva",
        base: 0.5,
        waves: [
          [26.5, 1.9, 5],
          [40.5, 1.5, 9],
        ],
      },
    ],
  },
  {
    ...{ id: "calls", name: "Calls" },
    who: [
      {
        id: "fay",
        name: "Fay",
        base: 0.2,
        waves: [
          [29, 0.6, 3],
          [34, 0.9, 7],
        ],
      },
      {
        id: "gus",
        name: "Gus",
        base: 0.2,
        waves: [
          [35.4, 1, 6],
          [42, 0.8, 4],
        ],
      },
    ],
  },
  {
    ...{ id: "rest", name: "Files" },
    who: [
      {
        id: "hal",
        name: "Hal",
        base: 3.4,
        waves: [
          [22, 5, 1.6],
          [39, 4, 2],
        ],
      },
      { id: "ida", name: "Ida", base: 2.1, waves: [[31, 6, 1.4]] },
    ],
  },
];
/** Each day is a bit like the others. Nobody has measured for some hours of the fifth one. */
function measured({ base, waves }: Person, seed: number, day: number): Series {
  const [shift, more] = [(dice(seed + day * 7.7) - 0.5) * 2.4, 0.65 + dice(seed * 3.1 + day) * 0.6];
  const isWeekend = day === 2 || day === 3;
  return Array.from({ length: COUNT }, (_, k) => {
    const hour = 19 + (k * STEP) / 3600;
    if (day === 4 && hour > 26.4 && hour < 30.1) {
      return null;
    }
    const all = waves.reduce(
      (sum, [middle, wide, high]) =>
        sum + high * Math.exp(-(((hour - middle - (day === 0 ? 0 : shift)) / wide) ** 2)),
      base,
    );
    const noise = 0.95 + 0.1 * dice(seed * 91.7 + k * 1.37 + day * 1000);
    return Math.max(0, all * noise * (day === 0 ? 1 : more) * (isWeekend ? 0.6 : 1));
  });
}
const added = (all: readonly Series[]): Series =>
  (all[0] ?? []).map((_, k) =>
    all.reduce<number | null>((sum, of) => {
      const value = of[k] ?? null;
      return sum === null || value === null ? null : sum + value;
    }, 0),
  );

/** All lanes of one level, and what they're about. */
export interface Level {
  readonly says: string;
  readonly about: string;
  readonly lanes: readonly Lane[];
  readonly depth: "each" | "days";
  readonly usual?: readonly Series[];
}
const DAYS = ["Today", "Yesterday", "Sunday", "Saturday", "Friday", "Thursday", "Wednesday"];
const peopleIn = ({ who, id: kind }: Kind, n: number, day: number): readonly Lane[] =>
  who.map((person, k) => ({
    ...{ id: person.id, name: person.name, kind },
    of: measured(person, n * 10 + k + 1, day),
  }));
/** Everything is there from the beginning, so no picture has to wait for it. */
const all = DAYS.map((name, day) => {
  const kinds = KINDS.map((kind, n): readonly [Lane, readonly Lane[]] => {
    const people = peopleIn(kind, n, day);
    const { id, name: says } = kind;
    return [{ id, name: says, kind: id, of: added(people.map(({ of }) => of)) }, people];
  });
  const lane: Lane = { id: `day-${day}`, name, of: added(kinds.map(([{ of }]) => of)) };
  return { lane, kinds };
});
const usual = all.slice(1).map(({ lane }) => lane.of);
const WEEK: Level = {
  ...{ says: "Messages of a week", about: "Each day behind the one after it", depth: "days" },
  lanes: all.map(({ lane }) => lane),
};
/** What a path leads to: the week, one of its days, and in that one kind of messages. */
export function levelAt([day, kind]: readonly string[]): Level {
  const own = all.find(({ lane }) => lane.id === day);
  if (!own) {
    return WEEK;
  }
  const inside = own.kinds.find(([{ id }]) => id === kind);
  if (inside) {
    const [{ name }, lanes] = inside;
    const about = `${own.lane.name}, by who has sent them`;
    return { says: `${name} of a day`, about, depth: "each", lanes };
  }
  return {
    ...{ says: "Messages of a day", about: `${own.lane.name}, by what is in them`, depth: "each" },
    lanes: own.kinds.map(([lane]) => lane),
    ...(own === all[0] && { usual }),
  };
}
