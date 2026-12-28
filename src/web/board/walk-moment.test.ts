// What one sees of the pages at a step, and how what is new opens.
import { describe, expect, it } from "vitest";
import { asNotes } from "#board/fixture";
import { momentAt, type Step, stepsOf } from "#board/walk";
import { alone } from "#board/wire";
import { leadsSeen } from "#web/board/arrows";
import { surfaceOn } from "#web/board/fixture";
import type { Surface } from "#web/board/surface";

const TEXT = `Ada: screen, 390 x 844
  Head: 60 high
  List: rest, scrolls
    Old: 60 high
    New: 60 high
    Older: 60 high
    Hint: text "Nobody has written yet", only in empty
  Write: row
    Send: button "Send"
  No connection: 320 wide, over Ada, middle
    Again: button "Try again"

Server: row, 630 wide
  Door: service, 190 wide, 96 high
  Database: database, 190 wide, 96 high

Send -> Door: sends
Door -> Database: writes it down
`;
const STEPS: readonly Step[] = [
  { id: "s1", n: 1, says: "Ada writes.", looks: ["Ada.Write"] },
  { id: "s2", n: 2, says: "It's there.", shows: ["Ada.List.New"], looks: ["Ada"] },
  {
    id: "s3",
    n: 3,
    says: "It goes to the server.",
    shows: ["Server.Door"],
    looks: ["Server.Door"],
  },
  { id: "s4", n: 4, says: "Without a connection it waits.", shows: ["Ada.No connection"] },
  { id: "s5", n: 5, says: "It's written down.", shows: ["Server.Database"] },
  {
    id: "s6",
    n: 6,
    says: "At first there is nothing.",
    shows: ["Ada.List.empty"],
    looks: ["Ada.List"],
  },
];
const seen = (surface: Surface): readonly string[] =>
  surface.sheets.all.flatMap(({ glide: { part, goal } }) =>
    goal.page.cells.flatMap(({ at, box }) => (part.isThere[at] ? [box.name] : [])),
  );
/** Goes to a step. Comes back with the names of what opens. */
function go(surface: Surface, k: number): readonly string[] {
  const moment = momentAt(surface.copy.shown, stepsOf(surface.copy.notes.values()), k - 1);
  surface.play(moment);
  return surface.sheets.all.flatMap(({ glide }) => {
    const fresh = glide.leave(moment.later);
    fresh.forEach((at) => glide.open(at));
    return fresh.map((at) => glide.goal.page.cells[at]?.box.name ?? "");
  });
}
function rest(surface: Surface): number {
  let pictures = 0;
  while (surface.sheets.all.map(({ glide }) => glide.step(16)).includes(true)) {
    pictures += 1;
  }
  return pictures;
}
const board = (): Surface => {
  const surface = surfaceOn(
    alone({
      n: 0,
      text: TEXT,
      beside: { places: { Ada: [0, 0], Server: [600, 300] }, notes: asNotes(STEPS) },
    }),
  );
  return surface;
};
const arrows = (surface: Surface): readonly string[] => leadsSeen(surface).map(({ name }) => name);

describe("a step", () => {
  it("shows what has come so far, and its arrows", () => {
    const surface = board();
    const all = seen(surface);
    expect(arrows(surface).length).toBe(2);
    go(surface, 1);
    expect(seen(surface)).toEqual(["Ada", "Head", "List", "Old", "Older", "Write", "Send"]);
    expect(arrows(surface)).toEqual([]);
    expect(rest(surface)).toBe(0);
    expect(go(surface, 2)).toEqual(["New"]);
    expect(rest(surface)).toBeGreaterThan(5);
    expect(go(surface, 3)).toEqual(["Server", "Door"]);
    rest(surface);
    expect(arrows(surface)).toEqual(["Ada.Write.Send -> Server.Door"]);
    go(surface, 4);
    expect(seen(surface).slice(-4)).toEqual(["No connection", "Again", "Server", "Door"]);
    go(surface, 5);
    expect(seen(surface)).not.toContain("No connection");
    expect(seen(surface)).toContain("Database");
    go(surface, 6);
    expect(seen(surface)).toContain("Hint");
    // Going back is nothing special.
    go(surface, 1);
    rest(surface);
    expect(seen(surface)).toEqual(["Ada", "Head", "List", "Old", "Older", "Write", "Send"]);
    // And the board is as it was.
    surface.play(undefined);
    surface.sheets.all.forEach(({ glide }) =>
      glide.leave(new Set()).forEach((at) => glide.open(at)),
    );
    rest(surface);
    expect(seen(surface)).toEqual(all);
  });
  it("keeps the room of what comes later, so nothing else moves when it comes", () => {
    const surface = board();
    go(surface, 1);
    const [sheet] = surface.sheets.all;
    const placesOf = (): string =>
      JSON.stringify([sheet?.glide.goal.part.y, sheet?.glide.goal.part.h]);
    const before = placesOf();
    go(surface, 2);
    expect(placesOf()).toBe(before);
  });
  it("still leaves it out when somebody else draws meanwhile", async () => {
    const wire = alone({
      ...{
        n: 0,
        text: TEXT,
        beside: { places: { Ada: [0, 0], Server: [600, 300] }, notes: asNotes(STEPS) },
      },
    });
    const surface = surfaceOn(wire);
    const ben = wire.seat({ id: "ben", name: "Ben" });
    const draw = (id: string, at: number, change: object): Promise<unknown> =>
      ben.send({ id, page: ben.page, at, changes: [change] as never });
    go(surface, 1);
    // One doesn't draw oneself meanwhile.
    expect(surface.make([{ do: "remove", box: "Ada.Head" }])).toBe(false);
    await draw("1", 0, { do: "add", into: "Ada", box: { name: "Foot", high: 40 } });
    expect(seen(surface)).toContain("Foot");
    expect(seen(surface)).not.toContain("New");
    expect(seen(surface)).not.toContain("Server");
    await draw("2", 1, { do: "rename", box: "Ada.List.New", name: "Newest" });
    const moment = momentAt(surface.copy.shown, stepsOf(surface.copy.notes.values()), 0);
    surface.sheets.all.forEach(({ glide }) => glide.leave(moment.later));
    expect(seen(surface)).not.toContain("Newest");
  });
});
