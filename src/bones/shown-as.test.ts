// A part that one always sees in the same state: what one writes for that, and what is there then.
import { describe, expect, it } from "vitest";
import { change } from "#bones/lines";
import { needs } from "#bones/needs";
import { readText, writeText } from "#bones/text";
import { statesWithin } from "#bones/shown-as";
import type { Tree } from "#bones/tree";

const TEXT = `Home: screen, 1280 x 800, row
  Side: same as Side
  Main: rest
    "Hello": title

Welcome: screen, 1280 x 800, row
  Side: same as Side, as signed out, 280 wide
  Main: rest
    Start: button "Begin"
Side: 280 x 700
  Menu: rest
    List: only in filled
      Bed: link, many
    Hint: text "No beds yet.", only in empty
  You: row
    Me: button, only in signed in
    Sign in: link, only in signed out
    Card: same as Card
Card: row
  Name: text, only in signed in
  Who: text "Nobody", only in signed out
`;
const { tree: TREE, wrong } = readText(TEXT);
const keysOf = (tree: Tree, page: string): readonly string[] => {
  const all: string[] = [];
  const walk = (one: ReturnType<typeof needs>, before: string): void => {
    for (const kid of one.inside) {
      all.push(`${before}${kid.key}${kid.states.length > 0 ? ` (${kid.states.join(", ")})` : ""}`);
      walk(kid, `${before}${kid.key}/`);
    }
  };
  walk(needs(tree, page), "");
  return all;
};

describe("a part that one always sees in one state", () => {
  it("is written and read the same way", () => {
    expect(wrong).toEqual([]);
    expect(writeText(TREE)).toBe(TEXT);
    const two = TEXT.replace("as signed out", "as signed out, as empty");
    expect(readText(two).tree.boxes[1]?.inside?.[0]?.as).toEqual(["signed out", "empty"]);
    expect(writeText(readText(two).tree)).toBe(two);
    // The usual look needs no word.
    const usual = TEXT.replace("as signed out", "as usual");
    expect(readText(usual).tree.boxes[1]?.inside?.[0]).toEqual({
      ...{ name: "Side", same: "Side", wide: 280 },
    });
  });
  it("knows all states in there, also those of the parts that it shows", () => {
    expect(statesWithin(TREE, TREE.boxes[2] as never)).toEqual([
      ...["filled", "empty", "signed in", "signed out"],
    ]);
  });
  it("needs nothing from code that isn't there then, and no word for the state", () => {
    expect(keysOf(TREE, "Home")).toEqual([
      ...["Side", "Side/Menu (filled, empty)", "Side/Bed", "Side/You (signed in, signed out)"],
      ...["Side/Me", "Side/Sign in", "Side/Card (signed in, signed out)", "Side/Card/Name"],
    ]);
    expect(keysOf(TREE, "Welcome")).toEqual([
      ...["Side", "Side/Menu (filled, empty)", "Side/Bed", "Side/Sign in", "Start"],
    ]);
  });
  it("says what is wrong with it", () => {
    const say = (line: string): readonly string[] =>
      readText(TEXT.replace("Side: same as Side, as signed out, 280 wide", line)).wrong.map(
        ({ line: at, what }) => `${at}: ${what}`,
      );
    expect(say("Side: same as Side, as signed ou")).toEqual([
      '7: nothing in "Side" is only in "signed ou". Did you mean "signed out"?',
    ]);
    expect(say("Side: 280 wide, as signed out")).toEqual([
      "7: `as signed out` is left out: only a part that is used again can always be in one state, as signed out",
    ]);
  });
  it("changes with one line, and says what nobody has drawn yet", () => {
    const after = (line: string): readonly [string | undefined, readonly string[]] => {
      const { tree, wrong: said } = change(TREE, line);
      return [
        writeText(tree).split("\n")[line.includes("Home") ? 1 : 6]?.trim(),
        said.map(({ what }) => what),
      ];
    };
    expect(after("set Home.Side: as signed out")).toEqual([
      ...["Side: same as Side, as signed out", []],
    ]);
    expect(after("set Welcome.Side: as empty, as signed in")).toEqual([
      ...["Side: same as Side, as empty, as signed in, 280 wide", []],
    ]);
    for (const line of ["not as signed out", "not as", "as usual"]) {
      expect(after(`set Welcome.Side: ${line}`)).toEqual(["Side: same as Side, 280 wide", []]);
    }
    expect(after("set Welcome.Side: as signed ou, 300 wide")).toEqual([
      "Side: same as Side, as signed ou, 300 wide",
      ['nothing in "Side" is only in "signed ou". Did you mean "signed out"?'],
    ]);
    // Another part can know that state as well, or not.
    expect(after("set Welcome.Side: same as Card")[0]).toBe(
      "Side: same as Card, as signed out, 280 wide",
    );
    expect(after("set Welcome.Side: same as Menu")[0]).toBe("Side: same as Side.Menu, 280 wide");
    expect(after("set Welcome.Side: button")[0]).toBe("Side: button, 280 wide");
  });
});
