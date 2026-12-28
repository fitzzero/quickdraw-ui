// Which pages are laid out again when somebody draws. The others stay as they are, also while something opens there.
import { expect, it } from "vitest";
import type { Change } from "#bones/act";
import { change } from "#bones/change";
import { readText } from "#bones/text";
import { MEANS } from "#board/fixture";
import { Sheets } from "#web/board/sheets";

const { tree } = readText(`Frame: screen, 390 x 844
  Bar: 60 high, row
    "Home": link
  Logo: picture, 40 high

Home: screen, 390 x 844
  Top: same as Frame.Bar
  Main: rest

Twice: screen, 390 x 844
  Again: same as Home.Top

Alone: screen, 390 x 844
  "Hello": text`);

/** The names of all pages that this has laid out again. */
function anew(...changes: readonly Change[]): readonly string[] {
  const sheets = new Sheets();
  sheets.follow(tree, MEANS);
  const before = new Map(sheets.all.map(({ name, glide }) => [name, glide.goal.part]));
  sheets.follow(change(tree, changes).tree, MEANS);
  const others = sheets.all.filter(({ name, glide }) => glide.goal.part !== before.get(name));
  return others.map(({ name }) => name);
}

it("lays out a page again when somebody has changed it, or a part that it shows", () => {
  const box = { name: "New", kind: "button" } as const;
  expect(anew({ do: "add", into: "Alone", box })).toEqual(["Alone"]);
  expect(anew({ do: "add", into: "Frame.Bar", box })).toEqual(["Frame", "Home", "Twice"]);
  // Nobody else shows the logo.
  expect(anew({ do: "set", box: "Frame.Logo", facts: { high: 80 } })).toEqual(["Frame"]);
  expect(anew({ do: "add", box: { ...box, kind: "screen" } })).toEqual(["New"]);
});
it("has the whole drawing in each page, also when that stays as it was", () => {
  const sheets = new Sheets();
  sheets.follow(tree, MEANS);
  const { tree: next } = change(tree, [{ do: "remove", box: "Alone" }]);
  sheets.follow(next, MEANS);
  expect(sheets.all.map(({ laid }) => laid.tree)).toEqual([next, next, next]);
});
it("knows how large a page would be after a change that nobody has made yet", () => {
  const sheets = new Sheets();
  const { tree: now } = readText(`Frame: screen, 390 x 844
  Bar: 60 high

Card: 300 wide
  Top: same as Frame.Bar`);
  sheets.follow(now, MEANS);
  const { tree: then } = change(now, [
    { do: "set", box: "Frame.Bar", facts: { high: 160 } },
    { do: "add", box: { name: "New", kind: "screen", wide: 500, high: 200 } },
  ]);
  const { wide, high } = sheets.sizeOf("Card", now);
  expect(sheets.sizeOf("Card", then)).toEqual({ wide, high: high + 100 });
  expect(sheets.sizeOf("New", then)).toEqual({ wide: 500, high: 200 });
  expect(sheets.sizeOf("Card", now)).toEqual({ wide: 300, high });
});
