// The boats in a harbour: a table with more rows than anybody can see at once. The head sorts them, a press on one shows more
// about it, and the nights of the watch are columns that nobody knows before the page runs.
import { each, type Fill, fill } from "@fitzzero/quickdraw-ui/draw";
import type { Screen, Setter } from "@fitzzero/quickdraw-ui/engine";
import Drawing from "./drawing";

type By = "name" | "home" | "berth" | "length" | "day";
export interface Boat {
  readonly id: number;
  readonly name: string;
  readonly home: string;
  /** The letter of a pier, and a place there. */
  readonly berth: readonly [pier: string, place: number];
  /** In meters. */
  readonly length: number;
  /** So many days ago it came. */
  readonly day: number;
  readonly isPaid: boolean;
}
export interface State {
  readonly boats: readonly Boat[];
  readonly by: By;
  readonly isDown: boolean;
  readonly chosen: number | undefined;
  /** How many nights the watch is planned for. */
  readonly nights: number;
  readonly isWatch: boolean;
}

const words = (all: string): readonly string[] => all.split(", ");
const FIRST = words(
  "Little, Old, Silent, Merry, Northern, Blue, Lazy, Seventh, Lucky, Paper, Winter, Golden",
);
const SECOND = words(
  "Heron, Lantern, Kettle, Comet, Anchor, Thistle, Otter, Sparrow, Button, Marigold, Puffin",
);
const PORTS = words("Tromsø, Aarhus, Lerwick, Brest, Vigo, Galway, Kiel, Gdańsk, Turku, Cork");
const MONTHS = words("January, February, March, April, May");
const DAYS = 28;

/** The same boats every time. So a test and a picture know them. */
const boatsOf = (count: number): readonly Boat[] =>
  Array.from({ length: count }, (_, id): Boat => {
    const nth = Math.floor(id / (FIRST.length * SECOND.length));
    const name = `${FIRST[id % FIRST.length]} ${SECOND[(id * 5) % SECOND.length]}`;
    return {
      ...{ id, name: nth === 0 ? name : `${name} ${nth + 1}` },
      home: PORTS[(id * 7) % PORTS.length] ?? "",
      berth: ["ABCDEF"[(id * 11) % 6] ?? "A", 1 + ((id * 13) % 170)],
      length: 5 + ((id * 37) % 190) / 10,
      day: (id * 17) % (MONTHS.length * DAYS),
      isPaid: (id * 7) % 5 !== 1,
    };
  });
const saidBerth = ({ berth: [pier, place] }: Boat): string => `${pier} ${place}`;
const saidDay = ({ day }: Boat): string =>
  `${(day % DAYS) + 1} ${MONTHS[Math.floor(day / DAYS)] ?? ""}`;

const ORDERS: Readonly<Record<By, (one: Boat, other: Boat) => number>> = {
  name: (one, other) => one.name.localeCompare(other.name),
  home: (one, other) => one.home.localeCompare(other.home),
  berth: ({ berth: [a, b] }, { berth: [c, d] }) => a.localeCompare(c) || b - d,
  length: (one, other) => one.length - other.length,
  day: (one, other) => one.day - other.day,
};
/** Another press on the same head turns them around. */
const sortedBy =
  (by: By) =>
  ({ boats, ...now }: State): Partial<State> => {
    const isDown = now.by === by && !now.isDown;
    const sorted = [...boats].sort(ORDERS[by]);
    return { by, isDown, boats: isDown ? sorted.reverse() : sorted };
  };

const BoatRow = (
  { id, isPaid, ...boat }: Boat,
  chosen: number | undefined,
  set: Setter<State>,
): Fill<typeof Drawing, "Boat"> => ({
  is: isPaid ? "paid" : "due",
  Name: boat.name,
  Home: boat.home,
  Berth: saidBerth({ id, isPaid, ...boat }),
  Length: `${boat.length.toFixed(1)} m`,
  Day: saidDay({ id, isPaid, ...boat }),
  Ask: () => set(({ boats }) => ({ boats: boats.map((one) => (one.id === id ? paid(one) : one)) })),
  on: id === chosen,
  onPress: () => set((now) => ({ chosen: now.chosen === id ? undefined : id })),
});
const paid = (boat: Boat): Boat => ({ ...boat, isPaid: true });

const WATCH = words("Ada, Ben, Cleo, Dan, Ella, Finn").map((name, id) => ({ id, name }));
const NIGHTS = words("Mon, Tue, Wed, Thu, Fri, Sat, Sun");
const HOURS = words("22 to 2, 2 to 6, off, the whole night");
const nightsOf = (count: number): readonly { readonly id: number }[] =>
  Array.from({ length: count }, (_, id) => ({ id }));
const hoursOf = (who: number, night: number): string => HOURS[(who * 3 + night * 2) % 4] ?? "";

const WatchRow = (
  { id: who, name }: (typeof WATCH)[number],
  nights: number,
): Fill<typeof Drawing, "Watch"> => ({
  "Who watches": name,
  When: each(nightsOf(nights), ({ id }) => hoursOf(who, id)),
  "All nights": String(nightsOf(nights).filter(({ id }) => hoursOf(who, id) !== "off").length),
});

/** The page with so many boats. */
export const mooringsWith = (count: number): Screen<State> => ({
  start: () => ({
    ...{ boats: boatsOf(count), by: "day", isDown: false, chosen: undefined },
    ...{ nights: 3, isWatch: false },
    ...sortedBy("name")({ boats: boatsOf(count) } as State),
  }),
  show: ({ boats, by, isDown, chosen, nights, isWatch }, set) => {
    if (isWatch) {
      return fill(Drawing, "Nights", {
        "One more": () => set((now) => ({ nights: now.nights + 1 })),
        Back: () => set(() => ({ isWatch: false })),
        Night: each(nightsOf(nights), ({ id }) => `${NIGHTS[id % 7]} ${id + 4}`),
        Watch: each(WATCH, WatchRow, nights),
      });
    }
    const head = (own: By) => ({
      onPress: () => set(sortedBy(own)),
      ...(by === own && { sorted: isDown ? ("down" as const) : ("up" as const) }),
    });
    const boat = boats.find(({ id }) => id === chosen);
    return fill(Drawing, "Moorings", {
      is: boats.length === 0 ? "empty" : boat ? "chosen" : null,
      Count: `${boats.length.toLocaleString("en-US")} boats`,
      "To nights": () => set(() => ({ isWatch: true })),
      "By boat": head("name"),
      "By home": head("home"),
      "By berth": head("berth"),
      "By length": head("length"),
      "By day": head("day"),
      Boat: each(boats, (one, which) => BoatRow(one, which, set), chosen),
      "Chosen name": boat?.name ?? "",
      "Chosen says": boat ? `From ${boat.home}, at ${saidBerth(boat)} since ${saidDay(boat)}.` : "",
    });
  },
});
