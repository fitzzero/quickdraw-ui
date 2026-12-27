// The words of one thread in one window, on good lines and on bad ones.
import { expect, it } from "vitest";
import { Saids } from "#board/said";
import type { Who, Word } from "#board/wire";

const [ADA, BEN]: readonly [Who, Who] = [
  { id: "ada", name: "Ada" },
  { id: "ben", name: "Ben" },
];
const word = (id: string, by: Who, says = id): Word => ({
  ...{ id, thread: "a", by, says, pins: [], when: 1 },
});
const shown = ({ all }: Saids): string =>
  all.map(({ says, state = "" }) => says + state).join(", ");

it("shows one's own word at once, and the server's word takes its place", () => {
  const saids = new Saids();
  saids.hear([word("1", BEN)]);
  saids.say({ id: "2", thread: "a", says: "Mine", on: ["Hoard.Dragon"] });
  expect(shown(saids)).toBe("1, Minegoes");
  expect(saids.all[1]).toMatchObject({ on: ["Hoard.Dragon"], pins: [] });
  // Somebody else was quicker.
  saids.hear([word("3", BEN)]);
  expect(shown(saids)).toBe("1, 3, Minegoes");
  saids.end("2", true);
  expect(shown(saids)).toBe("1, 3, Mine");
  saids.hear([{ ...word("2", ADA, "Mine"), pins: [1] }]);
  expect(shown(saids)).toBe("1, 3, Mine");
  expect(saids.all[2]).toEqual({ id: "2", by: ADA, says: "Mine", pins: [1], when: 1, on: [] });
});
it("keeps what hasn't arrived, and it goes once more with the same id", () => {
  const saids = new Saids();
  saids.say({ id: "1", thread: "a", says: "One", on: ["Hoard"] });
  saids.say({ id: "2", thread: "a", says: "Two" });
  saids.end("1", false);
  expect(shown(saids)).toBe("Onelost, Twogoes");
  saids.follow((path) => path.replace("Hoard", "Treasure"));
  expect(saids.all[0]?.on).toEqual(["Treasure"]);
  saids.say({ id: "1", thread: "a", says: "One", on: ["Treasure"] });
  expect(shown(saids)).toBe("Onegoes, Twogoes");
});
it("knows a word that has arrived, although nobody has said so", () => {
  const saids = new Saids();
  saids.say({ id: "1", thread: "a", says: "One" });
  saids.end("1", false);
  // The line is back, and all of it comes once more.
  saids.hear([word("0", BEN), word("1", ADA, "One")]);
  saids.hear([word("0", BEN), word("1", ADA, "One"), word("2", BEN)]);
  saids.end("1", false);
  expect(shown(saids)).toBe("0, One, 2");
});
