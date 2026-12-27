import { expect, it } from "vitest";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import { entries, type Tree } from "#bones/tree";
import { aboutBox } from "#board/about";
import { aboutAll, changesForAll, countOf, type One } from "#board/about-all";
import { changesFor, type Want } from "#board/adjust";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { Dice, tidyPage } from "#board/robot";

const TEXT = `Home: screen, 390 x 844
  Bar: row
    "Buy": button, 120 wide
    "Later": button, on
    Side: 80 wide
  "Hello": text, disabled
  List: rest, scrolls
    Card: many, 80 high

Shop: screen, 390 x 844

Desk: screen, 1280 x 800

Files: files
`;
const { tree: TREE } = readText(TEXT);
const on = (tree: Tree, paths: readonly string[]): readonly One[] =>
  paths.map((path) => ({ path, laid: layPage(tree, path.split(".")[0] ?? "", MEANS) }));
/** The drawing after all of them have changed. */
function after(tree: Tree, paths: readonly string[], want: Want): string {
  const { tree: next, wrong } = change(tree, changesForAll(on(tree, paths), want));
  expect(wrong).toEqual([]);
  return writeText(next);
}

it("says how many of each there are", () => {
  const laid = on(TREE, ["Home"])[0]?.laid;
  expect(countOf(laid, ["Home", "Shop"], 0)).toBe("2 pages");
  expect(countOf(laid, ["Home", "Shop"], 1)).toBe("2 pages and a sentence");
  expect(countOf(laid, ["Home"], 2)).toBe("a page and 2 sentences");
  expect(countOf(laid, ["Home", "Files", "Shop"], 3)).toBe("2 pages, a part and 3 sentences");
  expect(countOf(laid, ["Home.Bar", "Home.List", "Home.Hello"], 0)).toBe("3 boxes");
  expect(countOf(undefined, [], 2)).toBe("2 sentences");
});

it("shows what all of them have in common", () => {
  const both = aboutAll(on(TREE, ["Home", "Shop"]));
  expect(both?.kinds.filter(({ isOn }) => isOn).map(({ says }) => says)).toEqual(["Screen"]);
  expect(both?.sizes[0]).toMatchObject({ now: 390, by: "number" });
  expect(both?.screens.filter(({ isOn }) => isOn)).toEqual([{ screen: "Phone", isOn: true }]);
  // A page has no switches.
  expect(both?.flags).toEqual([]);

  const buttons = aboutAll(on(TREE, ["Home.Bar.Buy", "Home.Bar.Later"]));
  expect(buttons?.kinds.find(({ isOn }) => isOn)?.says).toBe("Button");
  expect(buttons?.flags.map(({ flag, isOn }) => [flag, isOn])).toEqual([
    ["example", false] as const,
    ...[["many", false] as const, ["rest", false] as const],
    ...[["on", undefined] as const, ["disabled", false] as const],
  ]);
  expect(buttons?.screens).toEqual([]);
});

it("leaves out what isn't the same for all of them", () => {
  const pages = aboutAll(on(TREE, ["Home", "Desk"]));
  expect(pages?.sizes).toEqual([
    { now: undefined, by: "number", could: [], from: 390 },
    { now: undefined, by: "number", could: [], from: 844 },
  ]);
  expect(pages?.screens.some(({ isOn }) => isOn)).toBe(false);
  const mixed = aboutAll(on(TREE, ["Home.Bar.Buy", "Home.Bar.Side"]));
  expect(mixed?.kinds.some(({ isOn }) => isOn)).toBe(false);
  // Each of them could be as wide as its content only if it has some.
  expect(mixed?.sizes[0].could).toEqual(["rest"]);
  const { flags = [] } = aboutAll(on(TREE, ["Home.Bar.Later", "Home.Hello"])) ?? {};
  expect(flags.map(({ flag }) => flag)).toEqual(["example", "many", "rest"]);
});

it("knows nothing when one of them isn't to be seen", () => {
  const { tree } = readText(`Home: screen
  List
    Empty: 40 high, only in empty
    Full: 40 high, only in full
`);
  expect(aboutAll(on(tree, ["Home.List", "Home.List.Full"]))).toBeUndefined();
  expect(aboutAll([])).toBeUndefined();
});

it("changes all of them, and each of them as if it were alone", () => {
  expect(after(TREE, ["Home", "Shop"], { do: "screen", screen: "Desk" })).toContain(
    "Shop: screen, 1280 x 800",
  );
  const wide = after(TREE, ["Home.Bar.Buy", "Home.Bar.Side"], { do: "size", way: 0, to: 64 });
  expect(wide).toContain('"Buy": button, 64 wide');
  expect(wide).toContain("Side: 64 wide");
});

it("turns a switch on for all of them, and off once all of them have it", () => {
  const paths = ["Home.Bar.Buy", "Home.Bar.Later"];
  const once = after(TREE, paths, { do: "flag", flag: "on" });
  expect(once).toContain('"Buy": button, 120 wide, on');
  expect(once).toContain('"Later": button, on');
  const twice = after(readText(once).tree, paths, { do: "flag", flag: "on" });
  expect(twice).not.toContain(", on");
});

it("makes examples of what all of them say, also where a name goes along", () => {
  const { tree } = readText(`Home: screen
  "Ada": text
  "Ben": text
  Role: text "Warden", example
  Empty: text
`);
  const switchOf = (now: Tree, ...paths: readonly string[]): unknown =>
    aboutAll(on(now, paths))?.flags.find(({ flag }) => flag === "example");
  const paths = ["Home.Ada", "Home.Ben", "Home.Role"];
  expect(switchOf(tree, ...paths)).toMatchObject({ isOn: undefined, isOff: false });
  // Whatever says nothing has no example either.
  expect(switchOf(tree, "Home.Ada", "Home.Empty")).toMatchObject({ isOn: false, isOff: true });
  const once = after(tree, paths, { do: "flag", flag: "example" });
  expect(once).toBe(`Home: screen
  Text: text "Ada", example
  Text 2: text "Ben", example
  Role: text "Warden", example
  Empty: text
`);
  const named = ["Home.Text", "Home.Text 2", "Home.Role"];
  expect(switchOf(readText(once).tree, ...named)).toMatchObject({ isOn: true });
  const back = after(readText(once).tree, named, { do: "flag", flag: "example" });
  expect(back).toContain('  "Ada": text\n  "Ben": text\n  Role: text "Warden"\n');
});

it("goes on with the drawing as it is after the one before", () => {
  // Each of them gets the next free name, and none of them the same one.
  const { tree } = readText("Page: screen\n\nPage 2: screen\n\nPage 3: screen\n");
  const next = after(tree, ["Page", "Page 2", "Page 3"], { do: "kind", kind: "service" });
  expect(next).toBe("Service: service\nService 2: service\nService 3: service\n");
});

it("does all of it on any page, and one alone changes as before", () => {
  const wants: readonly Want[] = [
    ...([
      { do: "size", way: 0, to: 100 },
      { do: "size", way: 1, to: "content" },
    ] as const),
    ...([
      { do: "size", way: 1, to: "rest" },
      { do: "flag", flag: "many" },
    ] as const),
    ...([
      { do: "flag", flag: "rest" },
      { do: "kind", kind: "button" },
    ] as const),
    ...([
      { do: "kind", kind: undefined },
      { do: "flag", flag: "scrolls" },
    ] as const),
  ];
  let [count, missed] = [0, 0];
  for (let seed = 1; seed <= 300; seed++) {
    const dice = new Dice(seed);
    const tree: Tree = { boxes: [tidyPage(seed)], arrows: [] };
    const all = dice.shuffle(
      entries(tree)
        .slice(1)
        .map(({ path }) => path),
    );
    const some = all.slice(0, 2 + dice.below(4));
    const paths = some.filter((path) => !some.some((one) => path.startsWith(`${one}.`)));
    const want = dice.pick(wants);
    const { wrong, tree: next } = change(tree, changesForAll(on(tree, paths), want));
    expect(wrong, `${seed}`).toEqual([]);
    if (want.do === "size" && want.way === 0) {
      const wideIn = (now: Tree, path: string): number | undefined => {
        const [{ laid } = { laid: undefined }] = on(now, [path]);
        const { box, sizes } = (laid && aboutBox(laid, path)) ?? {};
        return box?.wide ?? sizes?.[0].now;
      };
      for (const one of on(tree, paths)) {
        // Where there is no room for that, one alone doesn't get it either.
        const alone = change(tree, changesFor(one.laid, one.path, want)).tree;
        if (wideIn(alone, one.path) === 100) {
          count += 1;
          missed += wideIn(next, one.path) === 100 ? 0 : 1;
        }
      }
    }
    const [path = ""] = paths;
    const [one] = on(tree, [path]);
    if (one && want.do !== "flag") {
      expect(changesForAll([one], want)).toEqual(changesFor(one.laid, path, want));
    }
  }
  expect(count).toBeGreaterThan(70);
  // There can be room for each of them, but not for all.
  expect(missed / count).toBeLessThan(0.05);
});
