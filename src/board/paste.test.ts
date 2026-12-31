// What somebody pastes on a board: an agent's answer, a drawing, or any other words.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { BOARD_PAGE } from "#board/board-page";
import { clipHere, clipNote, clipOf } from "#board/clip";
import { forAgent } from "#board/for-agent";
import { type Drawn, pasted, type Target } from "#board/paste";
import { common } from "#board/rect";
import { Dice } from "#board/robot";
import { laySpots, type Lies } from "#board/rows";
import { change } from "#bones/change";
import { PAGE } from "#bones/page";
import { readText, writeText } from "#bones/text";
import type { Tree } from "#bones/tree";
import NightPost from "../../drawings/night-post";
import OneChat from "../../drawings/one-chat";

vi.setConfig({ testTimeout: 60_000 });

const sizeOf: Lies["sizeOf"] = (page, tree) => {
  const { wide = 390, high = 844 } = tree.boxes.find(({ name }) => name === page) ?? {};
  return { wide, high };
};
const on = (tree: Tree, more: Partial<Lies> = {}): Lies => ({
  ...{ tree, places: new Map(), notes: [], sizeOf },
  ...more,
});
const readAll = (text: string): Tree => {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  return tree;
};
const SHOP = readAll(`Home: screen, 1280 x 800, row
  Sidebar: 280 wide
    "Home": link
    Save: button
  Main: rest
    Cards: row
      Card: button, many
        Price: text "$5"
  Sure: 440 wide, over Home, middle
    "Yes": button

Shop: screen, 1280 x 800, row
  Sidebar: same as Home.Sidebar
  List: rest, scrolls
    Hint: text "Nothing here yet", only in empty

Save -> Sure: opens
Card -> Shop: goes there
`);
/** Far from all pages. */
const AWAY: Target = { at: [-9000, -9000] };

/** What a text does here, with what the board says when that's nothing. */
function paste(
  text: string,
  target = AWAY,
  tree = SHOP,
  own?: string,
): Partial<Drawn> & { says?: string } {
  let count = 0;
  return pasted(on(tree), text, target, () => `note ${(count += 1)}`, own);
}
/** The board after that as text, or what the board says. */
function after(text: string, target = AWAY, tree = SHOP, own?: string): string {
  const { changes, says } = paste(text, target, tree, own);
  if (!changes) {
    return says ?? "";
  }
  const next = change(tree, changes);
  expect(next.wrong).toEqual([]);
  return writeText(next.tree);
}
/** What is new on the board after that, line by line. */
function news(text: string, target = AWAY, tree = SHOP, own?: string): string {
  const before = new Set(writeText(tree).split("\n"));
  const lines = after(text, target, tree, own).split("\n");
  return lines.filter((line) => !before.has(line)).join("\n");
}
/** The sentence that a text becomes, if it does. */
const sentence = (text: string): string | undefined => {
  const { changes = [], beside } = paste(text);
  return changes.length === 0 ? (beside?.notes?.[0]?.says ?? undefined) : undefined;
};

const LINES = `add Settings: screen, 390 x 844
  Name: field "Your name"
  "Save it": button
add Save -> Settings: opens
set Main: scrolls`;
const DRAWING = `Settings: screen, 390 x 844
  Name: field "Your name"
  "Save it": button

Save it -> Name: checks it`;

describe("an answer as agents write it", () => {
  const done = after(LINES);

  it.each<[string, string]>([
    [
      "with a sentence before and after",
      `Here you go:\n\n\`\`\`\n${LINES}\n\`\`\`\n\nPaste that: it's done.`,
    ],
    ["in a block that's called text", `\`\`\`text\n${LINES}\n\`\`\``],
    ["in a longer mark", `\`\`\`\`quickdraw\n${LINES}\n\`\`\`\``],
    [
      "in two blocks",
      `First:\n\`\`\`\n${LINES.split("\n").slice(0, 3).join("\n")}\n\`\`\`\nThen:\n\`\`\`\n${LINES.split("\n").slice(3).join("\n")}\n\`\`\``,
    ],
    ["cut off before its last mark", `Sure.\n\`\`\`\n${LINES}`],
    [
      "with a block in a list",
      `1. Do this:\n\n   \`\`\`\n   ${LINES.replaceAll("\n", "\n   ")}\n   \`\`\`\n2. Look at it.`,
    ],
    ["with Windows line ends", `Hi\r\n\`\`\`\r\n${LINES.replaceAll("\n", "\r\n")}\r\n\`\`\`\r\n`],
    ["with tabs", LINES.replaceAll("  ", "\t")],
    ["with curly quotes", LINES.replaceAll(/"([^"]*)"/g, "“$1”")],
    ["with German quotes", LINES.replaceAll(/"([^"]*)"/g, "„$1“")],
    ["with single curly quotes", LINES.replaceAll(/"([^"]*)"/g, "‘$1’")],
    ["with real arrows", LINES.replace("->", "→")],
    ["with long arrows", LINES.replace("->", "⟶")],
    ["with fat arrows", LINES.replace("->", "=>")],
    ["with connect before the arrow", LINES.replace("add Save ->", "connect Save →")],
    [
      "with create and change and height/width",
      LINES.replace(
        "add Settings: screen, 390 x 844",
        "create Settings: screen, width 390, height 844",
      )
        .replace("add Save ->", "connect Save =>")
        .replace("set Main:", "change Main:"),
    ],
    ["with spaces that hold words together", LINES.replaceAll("  ", "\u00a0 ")],
    ["as a list", LINES.replaceAll(/^(?=\S)/gm, "- ")],
    ["as a list with numbers", LINES.replaceAll(/^(?=\S)/gm, "1. ")],
    ["with each line in marks", LINES.replaceAll(/^(\s*)(.+)$/gm, "$1`$2`")],
    [
      "with capitals",
      LINES.replaceAll(/^(add|set)/gm, (verb) => verb[0]?.toUpperCase() + verb.slice(1)),
    ],
    ["without the verb of a page and of an arrow", LINES.replaceAll(/^add /gm, "")],
    [
      "in another order",
      LINES.split("\n").slice(3).concat(LINES.split("\n").slice(0, 3)).join("\n"),
    ],
    ["with a word before the arrow", LINES.replace("add Save ->", "arrow Save ->")],
    // Whoever marks all of it in a chat gets everything but the marks.
    [
      "marked with the mouse",
      `'ll add a page for the settings, right of Shop. It has: a name.\n\ntext\nCopy code\n${LINES}\n\nPaste that: it's done!`,
    ],
    [
      "marked with a list below it",
      `Sure!\nTwo things change here:\n${LINES}\nThis adds:\n- A page for the settings\n2. An arrow to it\nSet the rest yourself.`,
    ],
  ])("%s", (_, text) => {
    expect(after(text)).toBe(done);
  });

  it("puts a dialog into the page that it lies over", () => {
    const text = `add Ask: 440 wide, over Shop, middle
  "Really?": title
add Ask.Yes: button
add Help: screen, 390 x 844
add Hint: 200 wide, over Help, bottom
add Below: 300 wide, over Home, right of Home`;
    const drawn = after(text);
    expect(drawn).toContain(`  Ask: 440 wide, over Shop, middle
    "Really?": title
    Yes: button
`);
    expect(drawn).toContain(`Help: screen, 390 x 844\n  Hint: 200 wide, over Help, bottom\n`);
    // Whoever says where it lies on the board means that.
    expect(drawn).toContain(`\nBelow: 300 wide, over Home`);
  });

  it("means its own boxes in an arrow when a name fits others as well", () => {
    const text = `add Ask: 440 wide, over Shop, middle
  "Yes": button
  Row: row
    Save: button
add Yes -> Ask: closes
add Save -> Yes`;
    const drawn = after(text);
    expect(drawn).toContain("Ask.Yes -> Ask: closes\n");
    expect(drawn).toContain("Row.Save -> Ask.Yes\n");
    // Whatever else it says about such a name could be about either of them.
    expect(paste(`${text}\nset Yes: 120 wide`).says).toMatch(/line 7, .* "Yes" fits 2 boxes/);
  });

  it("is one step, says where its page lies and shows it", () => {
    const places = new Map([
      ["Home", [0, 0] as const],
      ["Shop", [1440, 0] as const],
    ]);
    const made = pasted(on(SHOP, { places }), LINES, AWAY, () => "note");
    expect(made).toMatchObject({
      changes: [{ do: "add" }, { do: "connect" }, { do: "set" }],
      beside: { places: { Settings: [0, expect.any(Number)] } },
      picks: "Settings",
    });
  });

  it("can put pages in rows and write beside them", () => {
    const { beside, changes } = paste(`line up "1 Buy": Home, Shop\nwrite "Too small": at Save`);
    expect(changes).toEqual([]);
    expect(beside?.notes).toMatchObject([
      { says: "1 Buy", at: [expect.any(Number), expect.any(Number)] },
      { says: "Too small", on: "Home.Sidebar.Save" },
    ]);
  });

  const files = readdirSync(new URL("answers", import.meta.url));
  it("has twelve of two small models", () => {
    expect(files).toHaveLength(12);
  });
  it.each(files)("%s", (file) => {
    const text = readFileSync(new URL(`answers/${file}`, import.meta.url), "utf8");
    const tree = /^(mail|archive)/.test(file) ? NightPost : OneChat;
    const { changes = [], beside, says } = paste(text, AWAY, tree);
    expect(says).toBeUndefined();
    expect(change(tree, changes).wrong).toEqual([]);
    expect(changes.length + Object.keys(beside ?? {}).length).toBeGreaterThan(1);
    // A chat shows no marks. So nobody gets them who marks all of it with the mouse.
    expect(paste(text.replaceAll(/^```.*$/gm, "Copy code"), AWAY, tree)).toEqual({
      ...{ changes, beside },
      picks: expect.any(String),
    });
  });
});

describe("with a mistake in it", () => {
  it.each<[string, string, string]>([
    [
      "a name that isn't there",
      `${LINES}\nset Sav: 120 wide`,
      'Nothing is drawn, because of line 6, `set Sav: 120 wide`: no box is called "Sav", did you mean "Save"?',
    ],
    [
      "a verb that nobody knows, between two sentences",
      `Here you go:\n\nremve Save\n${LINES}\n\nThat's all.`,
      "Nothing is drawn, because of line 3, `remve Save`: I don't know `remve`. A change starts with add, set, move, rename or remove",
    ],
    [
      "a word that nobody knows",
      `Sure!\n\`\`\`\nadd Help: screen, 390 x 844\nset Save: 120 wide, blinking\n\`\`\``,
      "Nothing is drawn, because of line 2, `set Save: 120 wide, blinking`: I don't know `blinking`",
    ],
    [
      "a word that nobody knows in a drawing",
      `Help: screen, 390 x 844\n  Top: button, blinking`,
      "Nothing is drawn, because of line 2, `Top: button, blinking`: I don't know `blinking`",
    ],
    [
      "a page that isn't there",
      `line up "1 Buy": Home, Shop\nput Hme: below Shop`,
      'Nothing is drawn, because of line 2, `put Hme: below Shop`: no page is called "Hme". Did you mean "Home"?',
    ],
  ])("nothing is drawn: %s", (_, text, says) => {
    expect(paste(text)).toEqual({ says });
  });
});

describe("any other words", () => {
  it.each([
    "Ideas: a map, and a list",
    "Add a map later",
    "- Milk",
    "add a map later",
    "add a map: on the left",
    "- Milk\n- Eggs\n  - Brown ones",
    "1. Milk\n2. Eggs",
    "Home",
    "Put the map above the list",
    "put the map above the list",
    "Write a letter to Ada at home",
    "Remove the old one",
    "Set up a meeting: Monday, 3pm",
    "Move fast and break things",
    "Rename it later: maybe",
    "Line up: Ada, Ben, Cleo",
    "Meeting: 10:30, room 2",
    "Lights: on",
    "Wifi: on\nBluetooth: off",
    "TODO: fix the button",
    "https://example.com/home?q=save#top",
    "Why is the list so long?",
    "Dear Ada,\n\nthank you for the map.\n\nBen",
    "a -> b",
    "“It never works”, said Ben",
    "Delete the old one",
    "Create a new page later",
    "Change the color later",
    "Swap ideas with Ben",
    "const a = { b: 1 };",
    "```\nconst a = 1;\n```",
  ])("become a sentence: %s", (text) => {
    expect(sentence(text)).toBe(text);
  });

  it("stand where the mouse is, and never on a page", () => {
    const { beside, picks } = paste("Hello", { at: [2000, 3000] });
    expect(beside).toEqual({ notes: [{ id: "note 1", says: "Hello", at: [2000, 2985] }] });
    expect(picks).toBe("note 1");
    const { beside: other } = paste("Hello", { at: [600, 400] });
    const [x = 0, y = 0] = other?.notes?.[0]?.at ?? [];
    const words = { x, y, wide: 68, high: 30 };
    for (const spot of laySpots(on(SHOP))) {
      expect(common(words, spot)).toBe(0);
    }
  });

  it("have an end", () => {
    expect(sentence("a".repeat(300))).toHaveLength(300);
    expect(paste("a".repeat(301))).toEqual({
      says: "That's no drawing, and too long for a sentence.",
    });
    expect(paste(" \n\u0007 ")).toEqual({
      says: "There are no words in it that one could paste.",
    });
  });
});

describe("a drawing", () => {
  it("gives every page a free place near the mouse, and all others stay", () => {
    const text = `One: screen, 390 x 844\nTwo: screen, 1280 x 800\n\nOne -> Two: opens`;
    const target: Target = { at: [700, 500] };
    const { changes = [], beside } = paste(text, target);
    const { tree } = change(SHOP, changes);
    const places = new Map(Object.entries(beside?.places ?? {})) as Lies["places"];
    const spots = laySpots(on(tree, { places }));
    for (const one of spots) {
      for (const two of spots) {
        expect(one === two || common(one, two) === 0, `${one.key} on ${two.key}`).toBe(true);
      }
    }
    const was = new Map(laySpots(on(SHOP)).map(({ key, x, y }) => [key, [x, y]]));
    for (const { key, x, y } of spots.filter((spot) => was.has(spot.key))) {
      expect([x, y]).toEqual(was.get(key));
    }
  });

  it("gets numbers where names are taken, and all that points to them goes along", () => {
    const text = `Home: screen, 390 x 844
  Save: button
  Sure: over Home, middle
    "No": button
Shop: screen, 390 x 844
  Save: same as Home.Save
Home.Save -> Sure: opens
Shop.Save -> Home: goes there`;
    expect(news(text)).toBe(`Home 2: screen, 390 x 844
  Save: button
  Sure: over Home 2, middle
    "No": button
Shop 2: screen, 390 x 844
  Save: same as Home 2.Save
Sidebar.Save -> Home.Sure: opens
Home 2.Save -> Home 2.Sure: opens
Shop 2.Save -> Home 2: goes there`);
  });

  it("can name what is on the board already", () => {
    const text = `Help: screen, 1280 x 800, row
  Sidebar: same as Home.Sidebar
  Text: rest
Card -> Help: goes there`;
    const [page = "", arrow] = text.split(/\n(?=Card)/);
    expect(after(text)).toContain(`\n\n${page}\n\n`);
    expect(after(text)).toContain(`\n${arrow}\n`);
  });

  it("tells a link from the page that it leads to, and an arrow from a box to itself", () => {
    const menu = `Menu: screen, 390 x 844\n  "Shop": link\n\nMenu.Shop -> Shop: goes there\n`;
    expect(after(menu)).toContain("\nMenu.Shop -> Shop: goes there\n");
    // There is a Home.Main on the board as well. But this drawing is whole in itself, and means its own.
    const cart = `Cart: screen, 390 x 844
  Home: 300 high
    Main: 100 high
  Again: same as Home.Main
Main -> Main: goes on`;
    expect(paste(cart).changes).toMatchObject([
      { box: { name: "Cart", inside: [{ name: "Home" }, { same: "Cart.Home.Main" }] } },
      { arrow: { from: "Cart.Home.Main", to: "Cart.Home.Main" } },
    ]);
  });

  it("goes into the box that is selected, or else into the page below the mouse", () => {
    const text = `Buy: button "Buy it"`;
    const into = (target: Target): string | undefined => {
      const [one] = paste(text, target).changes ?? [];
      return one?.do === "add" ? one.into : undefined;
    };
    expect(into({ at: [0, 0], into: "Home.Main.Cards" })).toBe("Home.Main.Cards");
    expect(into({ at: [600, 400] })).toBe("Home");
    expect(into(AWAY)).toBe("");
    // Nothing goes into a text or into a part that is drawn elsewhere. It stands behind that.
    expect(paste(text, { at: [0, 0], into: "Shop.Sidebar" }).changes).toMatchObject([
      { into: "Shop", place: { after: "Shop.Sidebar" } },
    ]);
  });

  it("keeps the parts of a back end off a screen", () => {
    const text = `Mail: service\n  Inbox: queue`;
    expect(paste(text, { at: [600, 400], into: "Home.Main" }).changes).toMatchObject([
      { into: "" },
    ]);
  });

  it("is read the same with marks and without", () => {
    expect(after(`Like this:\n\`\`\`\n${DRAWING}\n\`\`\``)).toBe(after(DRAWING));
    expect(news(DRAWING)).toBe(DRAWING.replace("\n\n", "\n"));
    expect(after(`This is the page:\n\n${DRAWING}\n\nDo you like it?`)).toBe(after(DRAWING));
    // With something in it, that's a box and no sentence.
    expect(news("What is new?\n  List: 200 high")).toBe("What is new?\n  List: 200 high");
  });
});

describe("what somebody has copied on this board", () => {
  /** Copies a box and pastes it, here or on another board. */
  const again = (path: string, target = AWAY, tree = SHOP): string =>
    news(clipOf(SHOP, path), target, tree, clipHere(SHOP, path));

  it("still repeats the same parts, and elsewhere brings them along", () => {
    expect(again("Shop")).toBe(`Shop 2: screen, 1280 x 800, row`);
    expect(after(clipOf(SHOP, "Shop"), AWAY, SHOP, clipHere(SHOP, "Shop"))).toContain(
      `Shop 2: screen, 1280 x 800, row\n  Sidebar: same as Home.Sidebar\n`,
    );
    const other = readAll("Start: screen, 390 x 844\n");
    expect(again("Shop", AWAY, other)).toBe(`Shop: screen, 1280 x 800, row
  Sidebar: 280 wide
    "Home": link
    Save: button
  List: rest, scrolls
    Hint: text "Nothing here yet", only in empty`);
  });

  it("brings the arrows that start in it, and with a cut also those that end there", () => {
    expect(again("Home.Sidebar.Save", { at: [0, 0], into: "Shop" })).toBe(
      "  Save: button\nSidebar.Save -> Sure: opens\nShop.Save -> Sure: opens",
    );
    expect(clipHere(SHOP, "Shop")).not.toContain("->");
    expect(clipHere(SHOP, "Shop", true)).toContain("/Home.Main.Cards.Card -> Shop: goes there");
  });

  it("is meant for the state that one looks at", () => {
    const LIST = readAll(`Home: screen, 390 x 844
  List: rest
    Name: title
    Row: button, only in filled
    Hint: text "None", only in empty
`);
    const into = "Home.List";
    const looking = (is: string): Target => ({
      ...{ at: [0, 0], into },
      states: new Map([[into, { is }]]),
    });
    /** Copies a box of it, and pastes it while the list shows this state. */
    const copied = (path: string, target: Target): string =>
      news(clipOf(LIST, path), target, LIST, clipHere(LIST, path));
    expect(copied("Home.List.Row", looking("empty"))).toBe("    Row 2: button, only in empty");
    expect(copied("Home.List.Row", looking("filled"))).toBe("    Row 2: button, only in filled");
    // Without a chosen state, one sees what is always there. So the state that it had is all that anybody knows.
    expect(copied("Home.List.Row", { at: [0, 0], into })).toBe("    Row 2: button, only in filled");
    // One more of the same is in the same state, and always there when that one is.
    const more = { ...looking("filled"), into: "Home.List.Name" };
    expect(copied("Home.List.Name", more)).toBe("    Name 2: title");
    // An agent can say the state. Otherwise, it's the one that somebody looks at.
    expect(news(`Tip: text "Hi", only in empty`, looking("filled"), LIST)).toBe(
      `    Tip: text "Hi", only in empty`,
    );
    expect(news(`Tip: text "Hi"`, looking("empty"), LIST)).toBe(
      `    Tip: text "Hi", only in empty`,
    );
    const behind = { ...looking("empty"), into: "Home.List.Hint" };
    expect(news(`Tip: text "Hi"`, behind, LIST)).toBe(`    Tip: text "Hi", only in empty`);
  });

  it("stands behind what is selected when that's the same one", () => {
    const path = "Home.Main.Cards";
    const { changes, picks } = paste(
      clipOf(SHOP, path),
      { at: [0, 0], into: path },
      SHOP,
      clipHere(SHOP, path),
    );
    expect(changes).toMatchObject([{ into: "Home.Main", place: { after: path } }, {}]);
    expect(picks).toBe("Home.Main.Cards 2");
  });

  it("is still a sentence, however long it is and whatever it says", () => {
    for (const says of [
      "Go on.\n".repeat(60),
      "Help: screen, 390 x 844",
      'add "a": button',
      "\\",
    ]) {
      const { changes, beside } = paste(says, AWAY, SHOP, clipNote(says));
      expect(changes).toEqual([]);
      expect(beside?.notes).toMatchObject([{ says }]);
    }
  });

  it("is a box even when its name could be a line, or when it says nothing", () => {
    const tree = readAll(`Home: screen\n  add item: button\n  Plain\n`);
    expect(news(clipOf(tree, "Home.add item"), AWAY, tree, clipHere(tree, "Home.add item"))).toBe(
      "add item: button",
    );
    expect(news(clipOf(tree, "Home.Plain"), AWAY, tree, clipHere(tree, "Home.Plain"))).toBe(
      "Plain",
    );
  });
});

it("never breaks, whatever is in the text", () => {
  const texts = [LINES, DRAWING, writeText(SHOP), writeText(OneChat), forAgent(on(NightPost))];
  for (let seed = 1; seed <= 600; seed++) {
    const dice = new Dice(seed);
    const lines = dice.pick(texts).split("\n");
    for (let k = 0; k < 6; k++) {
      const [at, line] = [dice.below(lines.length), dice.pick(lines)];
      const cut = dice.below(line.length + 1);
      lines[at] = dice.pick([
        line,
        `  ${line}`,
        line.trimStart(),
        line.slice(cut),
        line.slice(0, cut),
        `${line.slice(0, cut)}${dice.pick([...'"“`:.,>\t/\\'])}${line.slice(cut)}`,
        `${dice.pick(["add", "set", "move", "remove", "rename", "put", "write", "line up"])} ${line}`,
      ]);
    }
    const text = lines.join("\n");
    const into = dice.pick([undefined, "Home", "Home.Main.Cards", "Shop.Sidebar", "Nowhere"]);
    const { changes, says } = paste(text, { at: [dice.from(-500, 3000), 300], into });
    expect(changes ? change(SHOP, changes).wrong : says, `${seed}: ${text}`).toBeTruthy();
    expect(changes && change(SHOP, changes).wrong, `${seed}: ${text}`).toEqual(changes && []);
  }
});

describe("the text for an agent", () => {
  it("shows no kind of line that pasting doesn't know", () => {
    const lines = `${PAGE}\n${BOARD_PAGE}`.split("\n").flatMap((line) => {
      // Behind some spaces, it says what the line does.
      const [example] = /^(?:line up|[a-z]+)(?::| (?=["A-Z])).+?(?=\s{2,}|$)/.exec(line) ?? [];
      return example ? [example] : [];
    });
    expect(lines.length).toBeGreaterThan(15);
    for (const line of lines) {
      const text = `\`\`\`\n${line}\n\`\`\``;
      const { changes = [] } = paste(text);
      const names = changes.flatMap((one) => (one.do === "add" ? [one.box.name] : []));
      // Not all of their boxes are here. But it's never any other words, and no box that begins with the verb.
      expect(sentence(text), line).toBeUndefined();
      expect(
        names.filter((name) => line.startsWith(name)),
        line,
      ).toEqual([]);
    }
  });

  it("has the language, all pages, their rows, and what stands beside them", () => {
    const notes = [
      { id: "a", says: "1 Buy", at: [-300, 0] as const },
      { id: "b", says: "Too small", on: "Home.Sidebar.Save", by: "Ada" },
      { id: "c", says: "We start here", at: [0, 4000] as const },
    ];
    const text = forAgent(on(SHOP, { notes }));
    expect(text).toContain(`\`\`\`\n${writeText(SHOP)}\`\`\``);
    expect(text).toContain(`Its rows, from top to bottom:\n\n"1 Buy": Home, Shop\n`);
    expect(text).toContain(`"Too small": at Save, by Ada\n"We start here"\n`);
    expect(text).toContain("add Save -> Confirm: opens");
    expect(text).toContain("line up");
    // What a step of a walk says stands nowhere on the board, so it comes with the others of the walk.
    const step = { id: "s", says: "Here it begins.", step: { n: 1, looks: ["Shop"] } };
    expect(forAgent(on(SHOP, { notes: [...notes, step] }))).toBe(
      `${text}\nThe walk through it:\n\nstep 1: "Here it begins.", look at Shop\n`,
    );
  });

  it("says when there is nothing yet", () => {
    expect(forAgent(on({ boxes: [], arrows: [] }))).toMatch(/Nothing is on the board yet\.\n$/);
  });

  it("understands bare, arrow, and connect lines alike when pasted", () => {
    for (const prefix of ["", "arrow ", "connect ", "add arrow "]) {
      for (const mark of ["->", "→", "⟶", "=>"]) {
        const { changes = [] } = paste(`${prefix}Home.Sidebar.Save ${mark} Shop: opens`);
        expect(changes, `${prefix}${mark}`).toEqual([
          { do: "connect", arrow: { from: "Home.Sidebar.Save", to: "Shop", does: "opens" } },
        ]);
      }
    }
  });

  it("understands colon-free move, swap, and delete when pasted without fences", () => {
    expect(after("move Home.Sidebar.Save before Home")).toContain(
      '    Save: button\n    "Home": link',
    );
    expect(after("swap Home.Sidebar.Home and Save")).toContain(
      '    Save: button\n    "Home": link',
    );
    expect(after("delete Home.Main.Cards")).not.toContain("Cards: row");
  });
});
