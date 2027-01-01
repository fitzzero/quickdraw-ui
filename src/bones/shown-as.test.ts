// A part that one always sees in the same state: what one writes for that, and what is there then.
import { describe, expect, it } from "vitest";
import { find } from "#bones/address";
import { change } from "#bones/lines";
import { needs } from "#bones/needs";
import { resolve } from "#bones/resolve";
import { hasIn, insideAs, isSeenOn, type Shown, statesWithin, writtenIn } from "#bones/shown-as";
import { readText, writeText } from "#bones/text";
import { asOf, entries, type Tree } from "#bones/tree";
import { oddTree, withFields, withSame } from "#board/drawings";
import { Dice } from "#board/robot";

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
    // What the phone of somebody has written in the name of a state stays in there.
    const odd = TEXT.replaceAll("signed out", '"“away”"""');
    expect(readText(odd).tree.boxes[1]?.inside?.[0]?.as).toBe("“away”");
    expect(writeText(readText(odd).tree)).toBe(odd);
    // The usual look needs no word.
    const usual = TEXT.replace("as signed out", "as usual");
    expect(readText(usual).tree.boxes[1]?.inside?.[0]).toEqual({
      ...{ name: "Side", same: "Side", wide: 280 },
    });
  });
  it("knows all states in there, also those of the parts that it shows", () => {
    expect([...statesWithin(TREE, TREE.boxes[2] as never)]).toEqual([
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
      "7: `as signed out` is left out: only a part used again can say how one sees it, like same as Sidebar, as signed out",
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
    // The same one again is no other part, so what nobody has drawn yet stays as well.
    const twice = "set Welcome.Side: as gone\nset Welcome.Side: same as Side, 300 wide";
    expect(after(twice)[0]).toBe("Side: same as Side, as gone, 300 wide");
    expect(after("set Welcome.Side: button")[0]).toBe("Side: button, 280 wide");
  });
});

describe("a part that says itself how one sees another one in there", () => {
  const { tree } = readText(`Home: screen
  Side: same as Side, as open
  Foot: same as Foot, as open
Side
  Bar: same as Bar, as shut
  List: same as Bar
Foot
  Bar: same as Bar, as shut
Late: same as Bar, as shut
Again: screen
  Bar: same as Late, as open
Bar
  In: text, only in open
  Out: text, only in shut
  Go: button, only in shut`);
  it("keeps that, also where a page says another one", () => {
    expect(keysOf(tree, "Home").filter((key) => /\/.*\//.test(key))).toEqual([
      ...["Side/Bar/Out", "Side/Bar/Go", "Side/List/In", "Foot/Bar/Out", "Foot/Bar/Go"],
    ]);
    expect(keysOf(tree, "Late")).toEqual(["Out", "Go"]);
  });
  it("doesn't know the states of that one, because nobody can choose them any more", () => {
    const known = (name: string): readonly string[] => [
      ...statesWithin(tree, find(tree, name).box),
    ];
    expect([known("Side"), known("Foot")]).toEqual([["open", "shut"], []]);
    expect(readText(writeText(tree)).wrong).toEqual([
      { line: 3, what: 'nothing in "Foot" is only in "open"', isHint: true },
    ]);
  });
  it("counts less than whoever shows that part", () => {
    const on = (page: string): readonly string[] =>
      ["In", "Out"].filter((name) => isSeenOn(tree, find(tree, page).box, `Bar.${name}`));
    expect([on("Late"), on("Again")]).toEqual([["Out"], ["In"]]);
  });
  it("can show the same one twice, each time in another state", () => {
    const side = find(tree, "Side").box;
    const as = (...states: readonly string[]): Shown => ({ box: side, whole: side, as: states });
    const isGo = ({ kind }: { readonly kind?: string }): boolean => kind === "button";
    expect([hasIn(tree, as("open"), isGo), hasIn(tree, as(), isGo)]).toEqual([true, true]);
    const turned = change(tree, "move Side.List: first").tree;
    expect(hasIn(turned, { ...as("open"), box: find(turned, "Side").box }, isGo)).toBe(true);
    const all = ["Bar.In", "Bar.Out"].map((path) => isSeenOn(tree, find(tree, "Home").box, path));
    expect(all).toEqual([true, true]);
  });
});

describe("a part in two states at once", () => {
  const { tree } = readText(`Page: screen
  List: same as List
List
  Gray: text, only in loading
  Slow: text "The server is slow", only in loading, only in slow
  Row: link, many, only in filled
  Stop: button, only in filled, only in slow
  Heading: title`);
  const seen = (...as: readonly string[]): readonly string[] =>
    insideAs(tree, find(tree, "List").box, as).all.map(({ box }) => box.name);
  it("only has what needs no other one, as long as that is enough", () => {
    expect(seen("loading")).toEqual(["Gray", "Heading"]);
    expect(seen("loading", "slow")).toEqual(["Gray", "Slow", "Heading"]);
    expect(seen("slow", "filled")).toEqual(["Row", "Stop", "Heading"]);
  });
  it("brings along what a state takes that nothing needs alone", () => {
    // So all that knows it is there, as the words for a state on a board do.
    expect(seen("slow")).toEqual(["Gray", "Slow", "Row", "Stop", "Heading"]);
  });
  it("is as usual when nobody has drawn any of them", () => {
    expect(seen("failed")).toEqual(["Gray", "Slow", "Row", "Stop", "Heading"]);
    expect(insideAs(tree, find(tree, "List").box, ["failed"]).now).toEqual([]);
    // One that somebody has drawn counts all the same.
    expect(seen("failed", "loading")).toEqual(["Gray", "Heading"]);
  });
});

describe("a box in such a part", () => {
  it("is found where one sees it on that page, and isn't there where one never does", () => {
    expect(writtenIn(TREE, "Home.Side.You.Me")).toBe("Side.You.Me");
    expect(writtenIn(TREE, "Welcome.Side.You.Me")).toBeUndefined();
    expect(writtenIn(TREE, "Welcome.Side.You.Card.Who")).toBe("Card.Who");
    expect(writtenIn(TREE, "Welcome.Side.You.Card.Name")).toBeUndefined();
    const on = (page: string, path: string): boolean => isSeenOn(TREE, find(TREE, page).box, path);
    expect([on("Home", "Side.You.Me"), on("Welcome", "Side.You.Me")]).toEqual([true, false]);
    expect([on("Home", "Card.Who"), on("Welcome", "Card.Who")]).toEqual([true, true]);
  });
});

describe("what nobody has drawn yet", () => {
  const hints = (text: string): readonly unknown[] =>
    readText(text).wrong.map(({ line, isHint }) => [line, isHint]);
  it("is only a hint, so it stays in the drawing and counts as soon as somebody draws it", () => {
    const text = TEXT.replace("as signed out", "as gone");
    expect(hints(text)).toEqual([[7, true]]);
    const { tree } = readText(text);
    expect(writeText(tree)).toBe(text);
    expect(keysOf(tree, "Welcome")).toContain("Side/You (signed in, signed out)");
    const { tree: drawn, wrong: none } = change(tree, "add Side.You.Bye: text, only in gone");
    expect(none).toEqual([]);
    expect(keysOf(drawn, "Welcome")).not.toContain("Side/You (signed in, signed out)");
    expect(readText(writeText(drawn)).wrong).toEqual([]);
  });
  it("is said once all lines are done, by the line that has said it last", () => {
    const say = (...lines: readonly string[]): readonly string[] =>
      change(TREE, lines.join("\n")).wrong.map(({ line, what }) => `${line}: ${what}`);
    const set = "set Home.Side: as gone";
    expect(say(set)).toEqual(['1: nothing in "Side" is only in "gone"']);
    expect(say(set, "add Side.You.Bye: text, only in gone")).toEqual([]);
    expect(say(set, "set Home.Side: as usual")).toEqual([]);
    expect(say("rename Side: Bar", set)).toEqual(['2: nothing in "Bar" is only in "gone"']);
    expect(say(set, "rename Home: Start")).toEqual(['1: nothing in "Side" is only in "gone"']);
    expect(
      say("add Home.Row: row", "  Left: same as Side, as gone", "  Right: same as Card"),
    ).toEqual(['2: nothing in "Side" is only in "gone"']);
  });
  it("stands between the other lines in which something is wrong", () => {
    const { wrong: said } = change(
      TREE,
      "set Home.Side: 3x wide\nset Home.Side: as gone\nset Nope",
    );
    expect(said.map(({ line, isHint = false }) => [line, isHint])).toEqual([
      ...[1, 2, 3].map((line) => [line, line === 2]),
    ]);
  });
  it("comes with a guess, but not among hundreds of states", () => {
    const say = (count: number): string | undefined => {
      const all = Array.from({ length: count }, (_, k) => `\n  S${k}: text, only in state ${k}`);
      return readText(`Home: same as Side, as stat 5\nSide${all.join("")}`).wrong[0]?.what;
    };
    expect([say(100), say(101)]).toEqual([
      'nothing in "Side" is only in "stat 5". Did you mean "state 5"?',
      'nothing in "Side" is only in "stat 5"',
    ]);
  });
  it("isn't said of a state that is drawn there, however many others are", () => {
    const all = Array.from({ length: 300 }, (_, k) => `\n  S${k}: text, only in state ${k}`);
    const side = `Side: same as Foot\nFoot\n  Bar: same as Bar\nBar${all.join("")}`;
    expect(readText(`Home: same as Side, as state 250, as state 299\n${side}`).wrong).toEqual([]);
  });
  it("is told of a hundred different ones at most", () => {
    // Nobody makes that many slips in one text. And so a long chain of parts never has to keep more.
    const boxes = Array.from({ length: 101 }, (_, k) => `\n  B${k}: same as Side, as gone ${k}`);
    const { wrong: said } = readText(`Home: screen${boxes.join("")}\nSide\n  Go: button`);
    expect(said).toHaveLength(100);
    expect(said.at(-1)?.what).toBe('nothing in "Side" is only in "gone 99"');
  });
  it("is told of each box as if that one was alone, in any drawing", () => {
    let count = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const dice = new Dice(seed);
      const text = writeText(withSame(dice, withFields(dice, oddTree(dice))));
      const other = (state: string): string => dice.pick([state, state, "as gone", "as wrong"]);
      const { tree, wrong: told } = readText(text.replaceAll(/as (?:empty|full)\b/g, other));
      const all = entries(tree).flatMap(({ box }) => {
        const known = box.as === undefined ? undefined : statesWithin(tree, box);
        return asOf(box).filter((state) => known?.has(state) === false);
      });
      const said = told.flatMap(({ what, isHint }) => (isHint ? what : []));
      const states = said.map((what) => / only in "(\w+)"/.exec(what)?.[1]);
      expect(states.sort(), `${seed}`).toEqual(all.sort());
      count += all.length;
    }
    expect(count).toBeGreaterThan(200);
  });
  /** So long nobody waits, also on a busy machine. When each box looks through its part again, it's ten times as much and more. */
  const MOMENT = 2000;
  const lines = (line: (k: number) => string): string =>
    Array.from({ length: 1000 }, (_, k) => `${line(k)}\n`).join("");
  it.each<
    [
      what: string,
      part: (next: string, k: number) => string,
      state: (k: number) => string,
      count: number,
    ]
  >([
    ["knows the same states", (next) => `\n  Next: ${next}`, () => "gone", 1000],
    [
      "draws another one",
      (next, k) => `\n  Next: ${next}\n  Own: text, only in s${k}`,
      (k) => (k ? `s${k}` : "gone"),
      1,
    ],
    [
      "is the next one",
      (next, k) => (k < 999 ? `: ${next}` : `\n  Next: ${next}`),
      () => "gone",
      1000,
    ],
  ])(
    "is found in a moment when parts show each other in a chain, and each %s",
    (_what, part, state, count) => {
      const parts = lines((k) => {
        const next = k < 999 ? `same as Part${k + 1}` : "text, only in end";
        return `Part${k}${part(next, k)}`;
      });
      const boxes = lines((k) => `  B${k}: same as Part${k}, as ${state(k)}`);
      const from = performance.now();
      const { wrong: read } = readText(`Home: screen\n${boxes}${parts}`);
      const { wrong: added } = change(
        readText(`Home: screen\n${parts}`).tree,
        `add Home.Bar\n${boxes}`,
      );
      expect(performance.now() - from).toBeLessThan(MOMENT);
      expect([read.length, added.length]).toEqual([count, count]);
      expect(read[0]?.what).toBe('nothing in "Part0" is only in "gone"');
    },
  );
  it("isn't said by a line that is refused", () => {
    const { tree } = change(TREE, "set Home.Side: as gone");
    const { wrong: said } = change(tree, "add Home.Side: same as Side, as gone");
    expect(said).toEqual([
      { line: 1, what: '"Side" is already there, give one of them another name' },
    ]);
  });
  it("goes along with a part that isn't there at all, and so does any other state", () => {
    const { tree, wrong: said } = readText("Home: screen\n  Side: same as Nope, as signed out");
    expect(said).toEqual([
      { line: 2, what: '`same as Nope, as signed out` is left out: no box is called "Nope"' },
    ]);
    expect(tree.boxes[0]?.inside).toEqual([{ name: "Side" }]);
  });
  it("goes along with a part that can't be, because the box holds something of its own", () => {
    const why = (name: string): string =>
      `\`same as Side, as signed out\` is left out: "${name}" is a part used again, so it can't hold anything of its own`;
    const own =
      "Home: screen\n  Side: same as Side, as signed out\n    Go: button\nSide: 280 wide\n";
    const { tree, wrong: said } = readText(own);
    expect(said).toEqual([{ line: 2, what: why("Side") }]);
    expect(writeText(tree)).toBe(own.replace(": same as Side, as signed out", ""));
    const added = change(TREE, "add Home.New: same as Side, as signed out\n  Go: button");
    expect(added.wrong).toEqual([{ line: 1, what: why("New") }]);
    expect(find(added.tree, "Home.New").box).toEqual({
      ...{ name: "New", inside: [{ name: "Go", kind: "button" }] },
    });
  });
  it("is never something that could be wrong with a field", () => {
    const form = `Home: screen
  Form: same as Form, as wrong
  Mail: same as Mail, as wrong
  Side: same as Side, as wrong
Form
  Name: field
  Mistake: text "Too short", for Name, only in wrong
Mail: field
Side
  Go: button`;
    expect(readText(form).wrong.map(({ what }) => what)).toEqual([
      'nothing in "Side" is only in "wrong"',
    ]);
  });
});

it("can't be called usual, because that takes a state away", () => {
  const home = { name: "Home", inside: [{ name: "Side", same: "Side", as: "usual" }] };
  const { tree, wrong: said } = resolve({ boxes: [home, { name: "Side" }], arrows: [] });
  expect(said).toEqual([
    {
      box: "Home.Side",
      what: "`as usual` takes a state away again, so none can be called that here",
    },
  ]);
  expect(tree.boxes[0]?.inside).toEqual([{ name: "Side", same: "Side" }]);
});
it("is never what somebody meant with another slip", () => {
  const guessFor = (said: string): string | undefined =>
    /Did you mean `(.+)`/.exec(readText(`Home: ${said}`).wrong[0]?.what ?? "")?.[1];
  expect(["a button", "a field", "a slider"].map(guessFor)).toEqual(["button", "field", "slider"]);
  expect(["was open", "is text", "at button"].map(guessFor)).toEqual(Array(3).fill(undefined));
});
