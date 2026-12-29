// The same chart as a table: what somebody hears who can't see it.
import { expect, it } from "vitest";
import { chart } from "#chart/chart";
import { givenOf } from "#chart/fixture";

const HOUR = 3600;
const day = (values: (hour: number) => number | null): readonly (number | null)[] =>
  Array.from({ length: 289 }, (_, k) => values(k / 12));
const given = givenOf(
  [
    { id: "a", name: "Cranes & co", of: day((hour) => (hour === 13 ? 21.5 : 4)) },
    { id: "b", name: "Boats", of: day((hour) => (hour > 5 && hour < 7 ? null : 2.25)) },
    { id: "c", name: "Nobody", of: day(() => null) },
  ],
  { from: 0, view: { window: [0, 18 * HOUR] } },
);
/** The words of each row. */
const rowsOf = (html: string): readonly (readonly string[])[] =>
  [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row = ""]) =>
    [...row.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, words = ""]) => words),
  );

it("has a row for each lane, a column for each time below it, and the highest value", () => {
  const html = chart(given).table?.() ?? "";
  expect(rowsOf(html)).toEqual([
    ["", "00:00", "03:00", "06:00", "09:00", "12:00", "15:00", "18:00", "Highest"],
    ["Cranes &amp; co", ...Array.from({ length: 7 }, () => "4.0 kW"), "21.5 kW, 13:00"],
    [
      "Boats",
      "2.3 kW",
      "2.3 kW",
      "–",
      ...Array.from({ length: 4 }, () => "2.3 kW"),
      "2.3 kW, 00:00",
    ],
    ["Nobody", ...Array.from({ length: 7 }, () => "–"), "–"],
  ]);
  expect(html).toContain("<caption>Power of a day</caption>");
  // A screen reader says to which lane and to which time a number belongs.
  expect(html.match(/<th scope="row">/g)).toHaveLength(3);
  expect(html.match(/<th scope="col">/g)).toHaveLength(9);
});

it("hands over what was measured, the names of all lanes and the words around them", () => {
  const { reads, names, marks } = chart({ ...given, view: { at: 6 * HOUR + 100, chosen: "a" } });
  expect([reads.at, reads.says, reads.sum]).toEqual([6 * HOUR, "06:00", null]);
  expect(reads.lanes.map(({ says, value }) => [says, value])).toEqual([
    ["4.0 kW", 4],
    ["–", null],
    ["–", null],
  ]);
  expect(reads.whole).toMatchObject({ most: 40, depth: "each", chosen: "a" });
  const rows = (names.items ?? []).map((item) => names.row(item, names.shared));
  expect(rows.map(({ says, on }) => [says, on])).toEqual([
    ["Cranes & co", true],
    ["Boats", false],
    ["Nobody", false],
  ]);
  const words = (marks.items ?? []).map((item) => marks.row(item, marks.shared));
  expect(words).toEqual([
    ...["00:00", "03:00", "06:00", "09:00", "12:00", "15:00", "18:00", "21:00", "00:00"],
    ...["10.0 kW", "20.0 kW", "30.0 kW", "40.0 kW", "06:00", "4.0 kW"],
  ]);
});

it("adds up what is there at one moment, but no days", () => {
  const lanes = given.lanes.slice(0, 2);
  expect(chart({ ...given, lanes, view: {} }).reads).toMatchObject({ at: 24 * HOUR, sum: 6.25 });
  expect(chart({ ...given, lanes, depth: "days" }).reads.sum).toBeNull();
});

it("hands over the same objects as long as nothing is different, so no row of an app runs again", () => {
  const [one, other] = [
    chart({ ...given, view: { at: 0 } }),
    chart({ ...given, view: { at: 10 } }),
  ];
  expect(other.reads).toBe(one.reads);
  expect(other.names.shared).toBe(one.names.shared);
  expect(other.marks.items?.every((mark, k) => mark === one.marks.items?.[k])).toBe(true);
  const next = chart({ ...given, view: { at: 300, chosen: "b" } });
  expect(next.reads).not.toBe(one.reads);
  expect(next.names.shared).not.toBe(one.names.shared);
  // Two of them on one page have their words in other boxes. So a press never reaches the wrong one.
  const twin = chart({ ...given, view: { at: 0 }, words: { lane: "Lane 2" } });
  expect(twin.names.shared).not.toBe(one.names.shared);
});
