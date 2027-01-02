import { expect, it, vi } from "vitest";
import type { Change } from "#bones/act";
import { entryAt } from "#bones/address";
import { change } from "#bones/change";
import { readText, writeText } from "#bones/text";
import {
  type Box,
  type Entry,
  hasOwnSize,
  isSame,
  type Kind,
  KINDS,
  speaks,
  type Tree,
} from "#bones/tree";
import { become, couldBe, statesOf, turn } from "#board/become";
import { Copy } from "#board/copy";
import { MEANS } from "#board/fixture";
import { layPage, numberOf, rectOf } from "#board/lay";
import type { Rect } from "#board/rect";

const EVERY: readonly (Kind | undefined)[] = [undefined, ...KINDS];
const treeOf = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
/** The tree after some changes. All of them can be done, and all of it goes to text and back. */
function after(tree: Tree, changes: readonly Change[]): Tree {
  const answer = change(tree, changes);
  expect(answer.wrong).toEqual([]);
  const again = readText(writeText(answer.tree));
  expect(again.wrong).toEqual([]);
  expect(isSame(again.tree, answer.tree)).toBe(true);
  return answer.tree;
}
/** What the line of a box says once it has become something else. */
const line = (text: string, path: string, ...kinds: readonly (Kind | undefined)[]): string => {
  let [tree, now] = [treeOf(text), path];
  for (const kind of kinds) {
    const changes = become(tree, now, kind);
    now = change(tree, changes).moved.get(now) ?? now;
    tree = after(tree, changes);
  }
  const { name } = entryAt(tree, now)?.box ?? {};
  const found = writeText(tree)
    .split("\n")
    .find((one) => name !== undefined && new RegExp(`^ *"?${name}"?(:|$)`).test(one));
  return found?.trim() ?? "nothing";
};
const PAGE = "Home: screen, 390 x 844\n";

it("lets a box say its name once it can speak, and loses its height", () => {
  const box = `${PAGE}  Save: 200 wide, 60 high\n`;
  expect(become(treeOf(box), "Home.Save", "button")).toEqual([
    { do: "set", box: "Home.Save", facts: { kind: "button", words: "Save" }, not: ["high"] },
  ]);
  expect(line(box, "Home.Save", "button")).toBe('"Save": button, 200 wide');
  expect(line(box, "Home.Save", "toggle")).toBe('"Save": switch, 200 wide');
  expect(line(box, "Home.Save", "picture")).toBe("Save: picture, 200 x 60");
  // What it says goes on, and so does its name.
  const says = `${PAGE}  Save: button "Keep it", 200 wide\n`;
  expect(line(says, "Home.Save", "title")).toBe('Save: title "Keep it", 200 wide');
  // Back to a box, the words go.
  expect(line(says, "Home.Save", undefined)).toBe("Save: 200 wide");
  expect(line(says, "Home.Save", "picture")).toBe("Save: picture, 200 wide");
});

it("calls a box by what it is, as long as nobody has named it", () => {
  const box = `${PAGE}  Button: button\n  Box 3: 60 high\n`;
  expect(line(box, "Home.Box 3", "button")).toBe("Button 2: button");
  expect(line(box, "Home.Box 3", "toggle")).toBe("Switch: switch");
  expect(line(box, "Home.Box 3", "picture")).toBe("Picture: picture, 60 high");
  expect(line(box, "Home.Box 3", "button", "title", undefined)).toBe("Box");
  expect(line("Bottom: rest\n", "Bottom", "database")).toBe("Database: database, rest");
  // Somebody has typed this, because the board itself calls no plain box so.
  expect(line(`${PAGE}  Files: 60 high\n`, "Home.Files", "button")).toBe('"Files": button');
});

it("gives the size of a phone or a desk only to a screen", () => {
  expect(line("Page: screen, 390 x 844\n", "Page", "service")).toBe("Service: service");
  expect(line("Page: screen, 390 x 844\n", "Page", "service", "screen")).toBe(
    "Page: screen, 390 x 844",
  );
  expect(line("Shop: screen, 1280 x 800\n", "Shop", "job")).toBe("Shop: job, 1280 wide");
  expect(line("Shop: screen, 1280 x 800\n", "Shop", "job", "queue", "screen")).toBe(
    "Shop: screen, 1280 x 800",
  );
  // A plain box keeps what somebody has given it, and so does a part of a back end.
  expect(line("Shop: screen, 500 x 700\n", "Shop", undefined, "screen")).toBe(
    "Shop: screen, 500 x 700",
  );
  expect(line("Shop: service, 500 x 300\n", "Shop", "database")).toBe("Shop: database, 500 x 300");
});

it("lets a slider take the name of a box, and none of its words", () => {
  expect(line(`${PAGE}  Loud: 200 wide, 60 high\n`, "Home.Loud", "slider")).toBe(
    "Loud: slider, 200 wide",
  );
  expect(line(`${PAGE}  Loud: text "Loudness", rest\n`, "Home.Loud", "slider")).toBe(
    "Loud: slider",
  );
  expect(line(`${PAGE}  Loud: row\n`, "Home.Loud", "slider")).toBe("Loud: slider");
  expect(line(`${PAGE}  Box 3: 60 high\n`, "Home.Box 3", "slider", "button")).toBe(
    "Button: button",
  );
});

it("makes whatever speaks as high as its words, and a slider as high as itself, wherever it stands", () => {
  const places = {
    "in a page": `${PAGE}  Save: 200 wide, 160 high\n  Other: rest\n`,
    "with the rest of a page": `${PAGE}  Other: 60 high\n  Save: rest\n`,
    "in a row": `${PAGE}  Card: row\n    Photo: picture, 120 x 120\n    Save: 200 wide, 90 high\n`,
    "at the end of a row": `${PAGE}  Card: row, 200 high\n    Save: 200 wide, 90 high, right\n`,
    "on top": `${PAGE}  Save: 200 wide, 300 high, over Home, left\n`,
  };
  const seen = (tree: Tree, path: string): Rect => {
    const { part, page } = layPage(tree, "Home", { ...MEANS, over: path });
    return rectOf(part, numberOf(page, path));
  };
  for (const [where, text] of Object.entries(places)) {
    const [tree, path] = [treeOf(text), text.includes("Card") ? "Home.Card.Save" : "Home.Save"];
    for (const kind of EVERY.filter(hasOwnSize)) {
      // On top of a page, everything has more room around it.
      const only = where === "on top" ? ", over Home, middle" : "";
      const word = kind === "toggle" ? "switch" : kind;
      const alone = treeOf(`${PAGE}  Save: ${word}${speaks(kind) ? ' "Save"' : ""}${only}\n`);
      const { high } = seen(alone, "Home.Save");
      const made = after(tree, become(tree, path, kind));
      // It's where it was, and as wide.
      expect(seen(made, path), `${kind} ${where}`).toEqual({ ...seen(tree, path), high });
    }
  }
});

it("offers what a box could be where it is", () => {
  const tree = treeOf(`${PAGE}  Card
    Photo: picture
Gate: service
  Store: database
Mill
  Loom: job
`);
  const offers = (path: string): string =>
    couldBe(tree, path)
      .map(({ says, isOn, isOff }) => (isOn ? `(${says})` : isOff ? `-${says}` : says))
      .join(" ");
  expect(offers("Home.Card.Photo")).toBe(
    "Box Title Text Button Field Choice Switch Tick Slider Link (Picture)",
  );
  // With others in it, it can't say anything itself.
  expect(offers("Home.Card")).toBe(
    "(Box) -Title -Text -Button -Field -Choice -Switch -Tick -Slider -Link Picture",
  );
  expect(offers("Home")).toBe("(Screen) Box Service Database Files Queue Job External");
  expect(offers("Gate.Store")).toBe("Box Service (Database) Files Queue Job External");
  expect(offers("Mill.Loom")).toBe("Box Service Database Files Queue (Job) External");
  expect(offers("Home.Gone")).toBe("");
});

/** These names are taken wherever the box stands. */
const OTHERS: readonly Box[] = [{ name: "Title" }, { name: "Button" }, { name: "Page" }];
const HOME: Box = { name: "Home", kind: "screen", wide: 390, high: 844 };
/** A place for a box, and what the box says about itself there. */
type Spot = readonly [facts: Partial<Box>, path: string, around: (list: readonly Box[]) => Box[]];
const inHome = (inside: readonly Box[]): Box[] => [{ ...HOME, inside }];
const SPOTS: readonly Spot[] = [
  [{ high: 64 }, "Home.", inHome],
  [{ rest: true }, "Home.", inHome],
  [{ high: 64, inside: [{ name: "Photo" }] }, "Home.", inHome],
  [{ high: 64 }, "Home.Card.", (inside) => inHome([{ name: "Card", row: true, inside }])],
  [{ high: 64 }, "Gate.", (inside) => [{ name: "Gate", kind: "service", inside }]],
  [{ wide: 1280, high: 800 }, "", (boxes) => [...boxes]],
];
/** Boxes of every kind in every place, with a name that somebody has chosen and with one that's given. */
const BOXES = EVERY.flatMap((kind) =>
  // Nothing stands in a choice, or in a slider.
  SPOTS.filter(
    ([{ inside }, path]) =>
      (kind !== "screen" || path === "") && !((kind === "choice" || kind === "slider") && inside),
  ).flatMap(([facts, path, around]) =>
    ["Box 3", "Save"].map((name) => {
      const own = { ...facts, name, ...(kind && { kind }) };
      const box = speaks(kind) && name === "Save" ? { ...own, words: "Save it" } : own;
      return [`${path}${name}`, { boxes: around([...OTHERS, box]), arrows: [] }] as const;
    }),
  ),
);

/** What is wrong with a drawing in which this box has just become something else. */
function wrongIn(tree: Tree, path: string, kind: Kind | undefined): string | undefined {
  const { tree: again, wrong } = readText(writeText(tree));
  if (wrong.length > 0 || !isSame(again.boxes, tree.boxes)) {
    return "it doesn't come back from its text";
  }
  return entryAt(tree, path)?.box.kind === kind ? undefined : `it isn't a ${kind ?? "box"}`;
}
/** Makes it something else and back, and takes both back again. What comes back is what was wrong. */
function wrongWith(tree: Tree, path: string, kind: Kind | undefined): string | undefined {
  const { box } = entryAt(tree, path) as Entry;
  const { kind: first, inside } = box;
  const [copy, seen] = [new Copy("a", tree), [tree]];
  let [now, is] = [path, first];
  for (const next of [kind, first]) {
    const changes = become(copy.shown, now, next);
    const made = change(copy.shown, changes).tree;
    now = copy.make(changes).moved.get(now) ?? now;
    is = (inside && hasOwnSize(next)) || (next === "screen" && now.includes(".")) ? is : next;
    // Its new name was free already. So nothing had to give it another one.
    const why = isSame(copy.shown, made) ? wrongIn(made, now, is) : "its name was taken";
    if (why !== undefined) {
      return `${why}: ${writeText(made)}`;
    }
    seen.push(...(changes.length > 0 ? [made] : []));
  }
  for (const before of seen.reverse().slice(1)) {
    copy.undo();
    if (!isSame(copy.shown, before)) {
      return `back from ${kind}: ${writeText(copy.shown)}`;
    }
  }
  return undefined;
}
// It takes two seconds here, and a good deal longer where a machine is slow or busy.
vi.setConfig({ testTimeout: 60_000 });
it("makes every kind into every other one and back, and one undo takes back each step", () => {
  const all = BOXES.flatMap(([path, tree]) => EVERY.map((kind) => wrongWith(tree, path, kind)));
  expect(all.filter((one) => one !== undefined)).toEqual([]);
  expect(all.length).toBeGreaterThan(2500);
});

it("stays where it was in a row, also where the other kind would stand somewhere else", () => {
  const read = (facts: string): Tree =>
    readText(`Page: screen, 390 x 844\n  Card: row, 200 high\n    One: ${facts}\n`).tree;
  const says = (facts: string, kind?: "picture" | "button"): string =>
    writeText(after(read(facts), become(read(facts), "Page.Card.One", kind))).split("\n")[2] ?? "";
  expect(says("40 x 40", "picture")).toBe("    One: picture, 40 x 40, top");
  expect(says("picture, 40 x 40")).toBe("    One: 40 x 40, left middle");
  expect(says("picture, 40 x 40, bottom")).toBe("    One: 40 x 40, bottom");
  expect(says("picture, 40 x 40", "button")).toBe('    "One": button, 40 wide');
});

it("lets go of what only something can be that one can use, and one undo brings it back", () => {
  const { tree } = readText(`Home: screen, 390 x 844
  "Go now": button, on, disabled`);
  const copy = new Copy("a", tree);
  const box = (): Box | undefined => entryAt(copy.shown, "Home.Go now")?.box;
  copy.make(become(copy.shown, "Home.Go now", "text"));
  expect(box()).toMatchObject({ kind: "text", words: "Go now" });
  expect(statesOf(box() as Box)).toEqual([]);
  copy.undo();
  expect(box()).toMatchObject({ kind: "button", on: true, disabled: true });
  // A field is never on, but it can still be disabled.
  copy.make(become(copy.shown, "Home.Go now", "field"));
  expect(box()).toEqual({ name: "Go now", kind: "field", words: "Go now", disabled: true });
  copy.undo();
  for (const state of ["on", "disabled"] as const) {
    copy.make([turn(box() as Box, "Home.Go now", state)]);
    expect(box()?.[state]).toBeUndefined();
    copy.make([turn(box() as Box, "Home.Go now", state)]);
    expect(box()?.[state]).toBe(true);
  }
});
