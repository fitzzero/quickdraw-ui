// A harbour that somebody has made up, as a server would say it: what stands there right now, and how much power it has used in the
// last days, weeks and months. The same moment always has the same numbers.
import type { ChartOptions, Lane } from "@fitzzero/quickdraw-ui/chart";
import type { Plot, Tower } from "@fitzzero/quickdraw-ui/scene";

export const [MOST_POWER, MOST_WEIGHT] = [32, 94];
/** The most that a single thing uses, in kilowatts. */
export const MOST_EACH = 8;

export const KINDS = [
  { id: "crane", name: "Cranes", about: "3 of them" },
  { id: "boat", name: "Boats", about: "up to 3 at once" },
  { id: "shop", name: "Shops", about: "5 of them" },
  { id: "rest", name: "Rest", about: "pumps, lights, gate" },
] as const;
export type Kind = (typeof KINDS)[number]["id"];
/** Something in the harbour. It uses power in kilowatts, and weighs so many tons. */
export interface Work extends Pick<Tower, "calls"> {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly kind: Kind | "unnamed";
  readonly on: string;
  readonly power: number;
  readonly weight: number;
}
interface Known extends Work {
  /** From when to when it's there, as a part of a day that ends now. */
  readonly life: readonly [from: number, to: number];
}
export const PLOTS: readonly Plot[] = [
  { id: "pier", name: "Pier", size: 64 },
  { id: "hall", name: "Hall", size: 16 },
  { id: "yard", name: "Yard", size: 8 },
  { id: "gate", name: "Gate", size: 6 },
];

const thing = (
  [id, on, kind]: readonly [id: string, on: string, kind: Work["kind"]],
  name: string,
  about: string,
  [power, weight]: readonly [power: number, weight: number],
  life: Known["life"] = [0, 1],
): Known => ({ id, on, kind, name, about, power, weight, life });
/** What is there at 19:00, and what each of it uses then. */
const THERE: readonly Known[] = [
  thing(["ferry", "pier", "boat"], "Ferry to the islands", "loads cars", [3.1, 4.2], [0.62, 1]),
  thing(["night", "pier", "boat"], "Night boat", "waits for its captain", [0.9, 6.1], [0.5, 1]),
  thing(["crane-4", "pier", "crane"], "Crane 4", "lifts containers", [5.4, 2.9]),
  thing(["crane-1", "pier", "crane"], "Crane 1", "rests", [0.02, 2.3]),
  thing(["crane-2", "pier", "crane"], "Crane 2", "turns", [1.1, 2]),
  {
    ...thing(
      ["strange", "pier", "unnamed"],
      "A boat without a flag",
      "here for 12 minutes",
      [0.3, 0.7],
      [0.985, 1],
    ),
    calls: true,
  },
  thing(["pumps", "pier", "rest"], "Pumps", "keep the dock dry", [0.15, 1.2]),
  thing(["fish", "hall", "shop"], "Fish market", "open", [0.4, 0.64]),
  thing(["bakery", "hall", "shop"], "Bakery", "open", [0.05, 0.25]),
  thing(["post", "hall", "shop"], "Post office", "open", [0.04, 0.24]),
  thing(["cafe", "hall", "shop"], "Café", "open", [0.06, 0.19]),
  thing(["cold", "hall", "rest"], "Cold store", "at 2 degrees", [0.07, 0.28]),
  thing(["lights", "hall", "rest"], "Lights", "half of them", [0.04, 0.45]),
  thing(["train", "yard", "shop"], "Night train", "leaves at 4", [0.13, 0.9]),
  thing(["signals", "yard", "rest"], "Signals", "green", [0.1, 0.9]),
  thing(["gate", "gate", "rest"], "The gate", "3 lanes", [0.4, 0.4]),
];
/** They were there earlier today. */
const EARLIER: readonly Known[] = [
  thing(["fishing", "pier", "boat"], "Fishing boat", "unloads its catch", [2.4, 5.2], [0.1, 0.47]),
  thing(
    ["north", "pier", "boat"],
    "A ship from the north",
    "takes on water",
    [1.6, 3.4],
    [0.3, 0.66],
  ),
];
/** What else there is to see around the harbour. */
export const PLACES: readonly { readonly id: string; readonly says: string }[] = [
  { id: "Pier", says: "31 % · 18 %" },
  { id: "Hall", says: "2 % · 14 %" },
  { id: "Yard", says: "4 % · 19 %" },
  { id: "Lighthouse", says: "9 % · 26 %" },
  { id: "Pilot boat", says: "away since 14:02" },
  { id: "Fish market", says: "5 d · 38 ms" },
  { id: "Bakery", says: "2 h · 41 ms" },
  { id: "Post office", says: "1 h · 52 ms" },
  { id: "Café", says: "18 h · 35 ms" },
  { id: "Ice house", says: "down" },
  { id: "Museum", says: "2 d · 12 ms" },
];
export const LOOKS: readonly string[] = [
  "A boat without a flag came to the pier 12 minutes ago.",
  "The ice house hasn't answered since 14:20.",
];

// --- power, over time

const [MINUTE, HOUR, DAY] = [60, 3600, 86_400];
/** Every day of this harbour ends at 19:00. All times are in seconds, and the last one is now. */
export const NOW = Date.UTC(2026, 0, 14, 19) / 1000;
/** It says the same number for the same words, between 0 and 1. */
function chance(...words: readonly (string | number)[]): number {
  let state = 2_166_136_261;
  for (const letter of words.join(" ")) {
    state = Math.imul(state ^ (letter.codePointAt(0) ?? 0), 16_777_619) >>> 0;
  }
  state = Math.imul(state ^ (state >>> 15), 2_246_822_519) >>> 0;
  return ((state ^ (state >>> 13)) >>> 0) / 4_294_967_296;
}
const bump = (at: number, middle: number, wide: number, high: number): number =>
  high * Math.exp(-(((at - middle) / wide) ** 2));
/** How much each kind uses in the course of a day that begins at 19:00, as a part of all power that there is. */
const SHAPES: Readonly<Record<Kind, (at: number) => number>> = {
  crane: (at) =>
    0.008 +
    bump(at, 0.24, 0.035, 0.5) +
    bump(at, 0.34, 0.02, 0.34) +
    bump(at, 0.73, 0.045, 0.46) +
    bump(at, 1.01, 0.05, 0.204),
  boat: (at) =>
    0.02 +
    bump(at, 0.21, 0.1, 0.16) +
    bump(at, 0.42, 0.13, 0.2) +
    bump(at, 0.8, 0.12, 0.25) +
    bump(at, 1.03, 0.09, 0.1),
  shop: (at) => 0.021 + bump(at, 0.56, 0.03, 0.1),
  rest: (at) => 0.033 + bump(at, 0.1, 0.025, 0.03),
};
/** What nobody knows counts as the rest. */
const isOf = ({ kind }: Work, own: Kind): boolean => (kind === "unnamed" ? "rest" : kind) === own;
/** All that is of this kind, and how much of its power each of it uses at this moment. */
function partsAt(own: Kind, at: number): readonly (readonly [thing: Known, part: number])[] {
  const all = [...THERE, ...EARLIER].filter((one) => isOf(one, own));
  const each = all.reduce((sum, { power }) => sum + power, 0) / all.length;
  // Cranes and boats take turns. Close to now, it's as it is right now.
  const now = own === "crane" || own === "boat" ? Math.exp(-(((1 - at) / 0.08) ** 2)) : 1;
  const much = all.map(({ power, life }, n) => {
    const turn = each * (0.68 + 0.32 * Math.sin(at * (15 - 4 * n) + n * 2.1));
    return at < life[0] || at > life[1] ? 0 : now * power + (1 - now) * turn;
  });
  const sum = much.reduce((total, one) => total + one, 0);
  return all.map((one, n) => [one, sum === 0 ? 0 : (much[n] ?? 0) / sum]);
}
/** On this day of last week, nobody measured for two hours. */
const GAP = { day: 4, from: 0.4, to: 0.49 };
/** `day` counts back from today, and `at` says which part of that day it is. */
function powerOf(kind: Kind, day: number, at: number): number | null {
  if (day === GAP.day && at > GAP.from && at < GAP.to) {
    return null;
  }
  if (partsAt(kind, at).every(([, part]) => part === 0)) {
    return 0;
  }
  const isFree = day % 7 === 3 || day % 7 === 4;
  const isWork = kind === "crane" || kind === "boat";
  const busy = day === 0 ? 1 : (isFree && isWork ? 0.25 : 0.7) + 0.5 * chance(kind, day);
  const later = day === 0 ? 0 : (chance("later", day) - 0.5) * 0.09;
  // Today is in the middle of winter, and then a harbour needs the most.
  const season = (1 + 0.35 * Math.cos((day / 365) * 2 * Math.PI)) / 1.35;
  const trembles = 0.86 + 0.28 * chance(kind, day, Math.round(at * 240));
  return MOST_POWER * Math.max(0.004, SHAPES[kind](at - later) * busy * season * trembles);
}
/** What was there at a moment of today, and how much power each of it used then. */
const thereAt = (at: number): readonly Work[] =>
  KINDS.flatMap(({ id }) => {
    const all = powerOf(id, 0, at) ?? 0;
    return partsAt(id, at).flatMap(([{ life, ...one }, part]) =>
      at < life[0] || at > life[1] ? [] : { ...one, power: all * part },
    );
  });
export const WORK = thereAt(1);
/** A chart of the harbour's power, and what it says beside that. */
export interface Level extends Pick<ChartOptions, "lanes" | "depth" | "usual" | "from" | "step"> {
  readonly says: string;
  readonly about: string;
  readonly most: number;
  /** What stands below the name of each lane. */
  readonly abouts: readonly string[];
}
const EACH = 6 * MINUTE;
const STEPS = DAY / EACH + 1;
const START = NOW - DAY;
const sum = (rows: readonly (readonly (number | null)[])[]): readonly (number | null)[] =>
  (rows[0] ?? []).map((_, k) =>
    rows.every((row) => row[k] === null) ? null : rows.reduce((all, row) => all + (row[k] ?? 0), 0),
  );
const dayOf = (kind: Kind, day: number): readonly (number | null)[] =>
  Array.from({ length: STEPS }, (_, k) => powerOf(kind, day, k / (STEPS - 1)));
const NAMES = ["Today", "Yesterday", "Monday", "Sunday", "Saturday", "Friday", "Thursday"];

function kindsOf(day: number): Level {
  const lanes = KINDS.map(({ id, name }): Lane => ({ id, name, kind: id, of: dayOf(id, day) }));
  const name = NAMES[day] ?? "";
  return {
    ...{ lanes, depth: "each", most: MOST_POWER, from: START, step: EACH },
    says: day === 0 ? "Power of the harbour" : `Power on ${name}`,
    about:
      day === 0
        ? "The last 24 hours, by what used it. The band is what's usual"
        : "By what used it",
    abouts: KINDS.map(({ about }) => about),
    ...(day === 0 && {
      usual: [1, 2, 5, 6].map((one) => sum(KINDS.map(({ id }) => dayOf(id, one)))),
    }),
  };
}
/** What is in a kind, and how much of it each of those has. */
function partsOf(kind: Kind, day: number): Level {
  const all = dayOf(kind, day);
  const parts = all.map((_, k) => partsAt(kind, k / (STEPS - 1)));
  const own = (parts[0] ?? []).map(([one], n) => ({ one, n }));
  const lanes = own.map(
    ({ one: { id, name }, n }): Lane => ({
      ...{ id, name, kind },
      of: all.map((value, k) => (value === null ? null : value * (parts[k]?.[n]?.[1] ?? 0))),
    }),
  );
  const name = KINDS.find(({ id }) => id === kind)?.name ?? "";
  return {
    ...{ lanes, depth: "each", most: MOST_POWER / 2, from: START, step: EACH },
    ...{ says: `Power of the ${name.toLowerCase()}`, about: "One by one" },
    abouts: own.map(({ one }) => one.about),
  };
}
const daysOf = (): Level => ({
  ...{ depth: "days", most: MOST_POWER, from: START, step: EACH },
  ...{ says: "Power of the harbour", about: "The same hours of seven days, one behind the other" },
  lanes: NAMES.map(
    (name, day): Lane => ({
      ...{ id: `day-${day}`, name },
      of: sum(KINDS.map(({ id }) => dayOf(id, day))),
    }),
  ),
  abouts: NAMES.map((_, day) =>
    day === 0 ? "until now" : day === GAP.day ? "with a gap" : "all day",
  ),
});
const averageOf = (day: number, from: number, to: number): number => {
  const all = Array.from({ length: 6 }, (_, k) => {
    const at = from + ((to - from) * (k + 0.5)) / 6;
    return KINDS.reduce((total, { id }) => total + (powerOf(id, day, at) ?? 0), 0);
  });
  return all.reduce((total, one) => total + one, 0) / all.length;
};
const weeksOf = (): Level => ({
  ...{ depth: "weeks", most: MOST_POWER, from: NOW - 7 * DAY, step: 2 * HOUR },
  ...{ says: "Power of the harbour", about: "The same days of the last weeks" },
  lanes: ["This week", "Last week", "2 weeks ago", "3 weeks ago"].map(
    (name, week): Lane => ({
      ...{ id: `week-${week}`, name },
      of: Array.from({ length: 85 }, (_, k) => {
        const day = Math.min(6, Math.floor(k / 12));
        const at = (k - day * 12) / 12;
        return averageOf(week * 7 + 6 - day, Math.max(0, at - 1 / 12), Math.min(1, at + 1 / 12));
      }),
    }),
  ),
  abouts: ["until now", "", "", ""],
});
const MONTHS = ["January", "December", "November", "October", "September", "August"];
const monthsOf = (): Level => ({
  ...{ depth: "months", most: MOST_POWER / 2, from: NOW - 30 * DAY, step: DAY },
  ...{
    says: "Power of the harbour",
    about: "The same days of the last months, each day as one value",
  },
  lanes: MONTHS.map(
    (name, month): Lane => ({
      ...{ id: `month-${month}`, name },
      of: Array.from({ length: 31 }, (_, k) => averageOf(month * 30 + 30 - k, 0, 1)),
    }),
  ),
  abouts: MONTHS.map((_, month) => (month === 0 ? "until now" : "")),
});
/** From where one is in the past: `day-0`, and in that `crane`. Each level is made once. */
const levels = new Map<string, Level>();
export function levelAt(path: readonly string[]): Level {
  const name = path.join();
  const known = levels.get(name);
  if (known) {
    return known;
  }
  const [range = "days", kind] = path;
  const day = Number(/^day-(\d)$/.exec(range)?.[1] ?? Number.NaN);
  const own = KINDS.find(({ id }) => id === kind)?.id;
  const made = Number.isNaN(day)
    ? { days: daysOf, weeks: weeksOf, months: monthsOf }[
        range === "weeks" || range === "months" ? range : "days"
      ]()
    : own
      ? partsOf(own, day)
      : kindsOf(day);
  levels.set(name, made);
  return made;
}

// --- the last 24 hours, one quarter of an hour after the other

export const QUARTERS = 96;
/** Which time that is, such as "02:15". */
export const clockAt = (seconds: number): string =>
  new Date(seconds * 1000).toISOString().slice(11, 16);
export const timeAt = (quarter: number): number => START + (quarter / QUARTERS) * DAY;
export const EARLIER_TODAY: readonly (readonly Work[])[] = Array.from(
  { length: QUARTERS + 1 },
  (_, quarter) => thereAt(quarter / QUARTERS),
);
/** A bit later, everything uses a bit more or less. `beat` counts how often that was. */
export const laterThan = (work: readonly Work[], beat: number): readonly Work[] =>
  work.map((one) =>
    beat === 0
      ? one
      : {
          ...one,
          power: Math.min(7.6, Math.max(0.01, one.power * (0.8 + 0.41 * chance(one.id, beat)))),
          weight: one.weight * (0.97 + 0.06 * chance("weight", one.id, beat)),
        },
  );
/** What the four tiles say: the last values of each, from 0 to 1. */
export const wave = (n: number, beat: number): readonly number[] =>
  Array.from({ length: 60 }, (_, k) => {
    const at = k + beat;
    const [middle, high, slow] = [
      [0.36, 0.16, 7],
      [0.24, 0.02, 9],
      [0.3, 0.24, 4],
      [0.4, 0.26, 11],
    ][n] as [number, number, number];
    return Math.max(0.03, middle + high * Math.sin(at / slow) + 0.05 * chance(n, at));
  });
