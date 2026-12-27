// What somebody has drawn on a board is what runs: the text of the board becomes a file, and code gives it real people.
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";
import { writeCode } from "#code/index";
import type { Drawing } from "#draw/check";
import * as words from "#draw/index";
import { bones } from "#skin/index";
import { sample } from "#twin/sample";
import { write } from "#twin/write";
import { surfaceWith } from "#web/board/fixture";
import { set } from "#web/board/layer-asks";

/** Loads a file that a tool has written. */
const load = (code: string): Drawing =>
  runInNewContext(code.replace(/^import.*$/m, "").replace("export default ", ""), {
    ...words,
  }) as Drawing;
/** What one reads on the page, from top to bottom. */
const read = (drawing: Drawing, screen: string, values: unknown): readonly string[] =>
  write({ drawing, screen, values }, bones)
    .body.split(/<[^>]*>/)
    .filter(Boolean);

it("runs a list that somebody has drawn with one row", () => {
  const surface = surfaceWith(`Team: screen, 390 x 844
  "Members": title
  List: rest, scrolls
    Member: row, 60 high, many
      Who: text "Ada", rest
      Role: text "Warden"
  Count: text "12 people"
`);
  for (const box of ["Team.List.Member.Who", "Team.List.Member.Role", "Team.Count"]) {
    surface.pick(box);
    set(surface, { do: "flag", flag: "example" });
  }
  const code = writeCode(surface.copy.shown);
  expect(code).toContain('Who: text("Ada").example.rest,');
  const drawing = load(code);
  // Without code, one sees the examples in each row.
  const row = ["Ada", "Warden"];
  expect(read(drawing, "Team", sample(drawing, "Team"))).toEqual([
    ...["Members", ...row, ...row, ...row, "12 people"],
  ]);
  const people = ["Ben", "Cleo", "Dan"];
  const values = {
    Member: words.each(people, (one: string) => ({ Who: one, Role: `${one} cooks` })),
    Count: "3 people",
  };
  expect(read(drawing, "Team", values)).toEqual([
    ...["Members", "Ben", "Ben cooks", "Cleo", "Cleo cooks", "Dan", "Dan cooks", "3 people"],
  ]);
  // And while they are on their way, nobody sees who isn't there.
  const waiting = { Member: words.each(undefined, () => ({})), Count: undefined };
  expect(read(drawing, "Team", waiting)).toEqual(["Members"]);
});
