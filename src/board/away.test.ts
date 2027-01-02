// Deleting whatever somebody points at. It's always gone afterwards, all other pages look as they did before, and
// one undo brings everything back.
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { entryAt, whole } from "#bones/address";
import { change } from "#bones/lines";
import { readText, writeText } from "#bones/text";
import { type Box, entries, entriesOf, equal, saidStates, type Tree, WRONG } from "#bones/tree";
import { away } from "#board/away";
import { MEANS } from "#board/fixture";
import { layPage } from "#board/lay";
import { Copy } from "#board/copy";
import { gone } from "#board/gone";
import { partsOn } from "#board/as-shown";
import { lookOf } from "#board/looks";
import { anyTree, lostIn, SIGNED } from "#board/drawings";
import { Dice } from "#board/robot";
import { Room } from "#board/room";
import type { Sent } from "#board/wire";

vi.setConfig({ testTimeout: 60_000 });

/** Whether a page shows a box: its own, or one in a part that it repeats. */
const shows = (tree: Tree, page: Box, box: Box): boolean =>
  [page, ...partsOn(tree, page)].some((one) => entriesOf(one).some((entry) => entry.box === box));

/** Whether a tree has any box-level "wrong" state without a field. */
const hasOwnWrong = (tree: Tree): boolean =>
  entries(tree).some(({ box }) => {
    const all = whole(tree, box);
    return all.for === undefined && saidStates(all).includes(WRONG);
  });

/** Deletes this box, and looks whether all is well after that. In an odd drawing, not all looks can stay. */
function deleted(tree: Tree, path: string, isOdd = false): Tree {
  const copy = new Copy("a", tree);
  const { changes, given } = away(tree, path);
  const { wrong } = copy.make(changes);
  expect(wrong, `delete ${path}`).toEqual([]);
  const next = copy.shown;
  if (!hasOwnWrong(tree)) {
    expect(hasOwnWrong(next), `delete ${path}: no orphaned wrong state`).toBe(false);
  }
  for (const to of given.values()) {
    expect(entryAt(next, to), `delete ${path}: ${to} has got something`).toBeDefined();
  }
  if (next.boxes.length % 4 === 0) {
    // It can be read again without a mistake. That takes longer than all the rest.
    const again = readText(writeText(next));
    expect(lostIn(again.wrong), `delete ${path}`).toEqual([]);
    expect(equal(again.tree, next), `delete ${path}`).toBe(true);
  }
  const box = entryAt(tree, path)?.box as Box;
  for (const page of next.boxes) {
    const before = tree.boxes.find(({ name }) => name === page.name) as Box;
    // Whoever deletes something in a part means all pages that show it.
    if (!isOdd && (path === box.name || !shows(tree, before, box))) {
      // In a part that has just come there can be something that lies on top.
      const now = lookOf(next, page);
      const isSame = [...lookOf(tree, before)].every(([over, seen]) => seen === now.get(over));
      expect(isSame, `delete ${path}: ${page.name} looks as before`).toBe(true);
    }
  }
  copy.undo();
  expect(equal(copy.shown, tree), `take back: delete ${path}`).toBe(true);
  return next;
}
const APP = readText(readFileSync(new URL("app.txt", import.meta.url), "utf8")).tree;

it("deletes each page of an app, although others use its parts", () => {
  expect(APP.boxes).toHaveLength(30);
  for (const { name } of APP.boxes) {
    const next = deleted(APP, name);
    expect(next.boxes.map((box) => box.name)).toEqual(
      APP.boxes.map((box) => box.name).filter((one) => one !== name),
    );
  }
});

/** The drawing after somebody has deleted this box, and what the board says about it. */
function after(text: string, path: string, isOdd = false): readonly (string | undefined)[] {
  const { tree, wrong } = readText(text);
  expect(wrong).toEqual([]);
  deleted(tree, path, isOdd);
  const { changes, says } = gone(tree, path);
  return [writeText(change(tree, changes).tree), says];
}

it("gives a part to the first one who repeats it, with what that one says itself", () => {
  const app = `Desk: screen, 1280 x 800, row
  Side: 280 wide
    Logo: picture, 32 x 32
  Main: rest, scrolls
Phone: screen, 390 x 844
  Main: same as Desk.Main
  Side: same as Desk.Side, 300 wide, over Phone, left
Other: screen, 1280 x 800, row
  Side: same as Desk.Side
  More: same as Phone.Side, 200 wide
Phone.Side -> Other: goes there
Phone.Main -> Desk.Side: slides in
Desk.Side.Logo -> Desk: goes there
`;
  expect(after(app, "Desk")).toEqual([
    `Phone: screen, 390 x 844
  Main: rest, scrolls
  Side: same as Other.Side, 300 wide, over Phone, left

Other: screen, 1280 x 800, row
  Side: 280 wide
    Logo: picture, 32 x 32
  More: same as Other.Side, 200 wide, over Other, left

Phone.Side -> Other: goes there
Main -> Other.Side: slides in
`,
    'Its Side stands on "Other" now, and its Main on "Phone".',
  ]);
  // Only the box itself, although others need it.
  expect(after(app, "Desk.Side")[1]).toBe(
    '"Side" stands on "Other" now, where it\'s still needed.',
  );
});

it("says itself what it had from a part that says something else now", () => {
  const app = `Desk: screen
  Ask: 900 wide, over Desk, middle
    Text: text "Sure?"
Phone: screen
  Ask: same as Desk.Ask, 358 wide, over Phone, middle
Other: screen
  Ask: same as Desk.Ask, over Other, middle
`;
  expect(after(app, "Desk")[0]).toBe(`Phone: screen
  Ask: 358 wide, over Phone, middle
    Text: text "Sure?"

Other: screen
  Ask: same as Phone.Ask, 900 wide, over Other, middle
`);
});

it("gives a part to the one who sees it as usual, and the others go on seeing it in one state", () => {
  expect(after(SIGNED, "Side")).toEqual([
    `Home: screen, 1280 x 800, row
  Side: 280 wide
    List: rest
      Bed: link, many, only in filled
      Hint: text "No beds yet.", only in empty
    Me: button, 40 high, only in signed in
    Sign in: button, 64 high, only in signed out
    Card: same as Card
  Main: rest

Welcome: screen, 1280 x 800, row
  Side: same as Home.Side, as signed out
  Main: rest

Late: screen, 1280 x 800, row
  Side: same as Home.Side, as signed out
  Main: rest
Card: 200 x 90
  Name: text, only in signed in
  Who: text "Nobody", 30 high, only in signed out

Me -> Home: goes there
Sign in -> Home: opens
`,
    'Everything on "Side" stands on "Home" now, where it\'s still needed.',
  ]);
});
it("keeps only what one has seen there when nobody sees the part in another state", () => {
  const { tree } = change(readText(SIGNED).tree, "remove Home.Side");
  expect(after(writeText(tree), "Side")[0]).toBe(`Home: screen, 1280 x 800, row
  Main: rest

Welcome: screen, 1280 x 800, row
  Side: 280 wide
    List: rest
      Bed: link, many, only in filled
      Hint: text "No beds yet.", only in empty
    Sign in: button, 64 high
    Card: same as Card, as signed out
  Main: rest

Late: screen, 1280 x 800, row
  Side: same as Welcome.Side
  Main: rest
Card: 200 x 90
  Name: text, only in signed in
  Who: text "Nobody", 30 high, only in signed out

Sign in -> Home: opens
`);
});
it("prefers whoever sees a part as usual, also when somebody else comes first", () => {
  const [home = "", welcome = "", ...others] = SIGNED.split(/(?=^(?:Welcome|Late): )/m);
  const text = after([welcome, home, ...others].join(""), "Side")[0];
  expect(text).toContain("  Side: same as Home.Side, as signed out\n");
  expect(text).toMatch(/^Home: screen, .*\n {2}Side: 280 wide\n {4}List: rest$/m);
});
it.each([
  [
    "a form with its mistakes",
    ["same as Form, as wrong", "same as Form"],
    'Form\n  Mail: field\n  Mistake: text "No", for Mail, only in wrong',
  ],
  [
    "another state deeper in the part",
    ["same as Side, as shut", "same as Side"],
    "Side\n  Menu\n    Me: button, only in open\n    Ask: button, 64 high, only in shut",
  ],
])("prefers whoever sees it as usual to one who sees %s", (_what, [first, second], part) => {
  const [name = ""] = part.split("\n");
  const app = `One: screen, 390 x 844\n  Use: ${first}\nTwo: screen, 390 x 844\n  Use: ${second}\n${part}`;
  const text = after(app, name)[0];
  expect(text).toContain(
    `One: screen, 390 x 844\n  Use: same as Two.Use, ${first?.split(", ")[1]}\n`,
  );
  expect(text).toMatch(/^Two: screen, 390 x 844\n {2}Use\n {4}\w/m);
});
/** The same when something comes along that is only there in another state. So this compares only what one sees on each page. */
function afterSeen(text: string, path: string): string {
  const [next = ""] = after(text, path, true);
  const [before, now] = [text, next].map((one) => readText(one).tree);
  const seenOn = (tree: Tree | undefined, page: string): readonly string[] => {
    const { page: all, part } = layPage(tree as Tree, page, MEANS);
    return all.cells.flatMap(({ at, box }) => (part.isThere[at] ? [box.name] : []));
  };
  for (const { name } of now?.boxes ?? []) {
    expect(seenOn(now, name), `delete ${path}: what one sees on ${name}`).toEqual(
      seenOn(before, name),
    );
  }
  return next;
}
it("counts it as usual when what differs in there says itself in which state one sees it", () => {
  // So the first one can have it. Else the second one would, and then the first one would take the rest as well.
  const app = `One: screen, 390 x 844
  Side: same as Side, as shut
Two: screen, 390 x 844
  Side: same as Side, rest
Side
  Menu: same as Menu, as open, only in shut
  Wait: text "Wait", only in loading
Menu
  Me: button, only in open
  Ask: button, 64 high, only in shut`;
  const text = afterSeen(app, "Side");
  expect(text).toContain("  Side\n    Menu: same as Menu, as open, only in shut\n");
  expect(text).toContain("  Side: same as One.Side, rest\n");
});
it("gives a part to the page that always shows what one sees of it anyway, when none shows it as usual", () => {
  const [home = "", ...others] = SIGNED.split(/(?=^(?:Welcome|Late|Side): )/m);
  const last = home.replace("same as Side", "same as Side, as signed in");
  const text = afterSeen([...others.slice(0, 2), last, ...others.slice(2)].join(""), "Side");
  expect(text).toMatch(/^Home: screen, .*\n {2}Side: 280 wide\n {4}List: rest$/m);
  expect(text.match(/Side: same as Home\.Side, as signed out/g)).toHaveLength(2);
});
const PLANTS = `Home: screen, 390 x 844
  List: same as List, rest
Empty: screen, 390 x 844
  List: same as List, as empty
List
  Plant: link, many, only in filled
  Hint: text "No plants yet.", only in empty
  Wait: 30 high, only in loading`;
it("prefers the right state to the right size, because a page can't take back what a part says", () => {
  // The other one can't say that it doesn't take the rest. But without its state, it would show plants.
  const text = afterSeen(PLANTS, "List");
  expect(text).toContain("  List: rest\n    Plant: link, many, only in filled\n");
  expect(text).toContain("  List: same as Home.List, as empty\n");
});
it("gives all of a part to the first page when none shows what one sees of it anyway", () => {
  // Nobody can give each of them a part of its own, or its arrows would be there twice as well.
  const app = PLANTS.replace("same as List, rest", "same as List, as loading");
  const text = after(app, "List", true)[0];
  expect(text).toContain("  List\n    Plant: link, many, only in filled\n");
  expect(text).toContain("  List: same as Home.List, as empty\n");
});
it("keeps the state in which a page shows a part, also when nobody has drawn that yet", () => {
  const { tree } = readText(PLANTS.replace("as empty", "as gone").replace(", rest", ""));
  expect(writeText(deleted(tree, "List"))).toContain("  List: same as Home.List, as gone\n");
  // And so it does without a part in between that only shows another one.
  const between = PLANTS.replace("same as List, as empty", "same as Stub, as gone");
  const { tree: two } = readText(`${between}\nStub: same as List`);
  expect(writeText(deleted(two, "Stub"))).toContain("  List: same as List, as gone\n");
});
it("keeps all of a part when a page shows a piece of it in another way", () => {
  const app = `Home: screen, 390 x 844
  Menu: same as Side.Menu
Gate: screen, 390 x 844
  Side: same as Side, as shut
Side
  Menu
    Me: button, only in open
    Ask: button "Ask", only in shut
  Foot: text "Foot"`;
  const text = after(app, "Side", true)[0];
  expect(text).toContain("    Menu\n      Me: button, only in open\n");
  // When that piece knows nothing of the state, only what one sees stays. And so it does when it's shown in the same one.
  for (const other of ["same as Side.Foot", "same as Side.Menu, as shut"]) {
    const own = after(app.replace("same as Side.Menu", other), "Side")[0];
    expect(own).toContain('    Menu\n      "Ask": button\n    "Foot": text\n');
    expect(own).not.toContain("as shut");
  }
});
it("keeps all of a part that shows a piece of itself in another way", () => {
  const app = `Gate: screen, 390 x 844
  Side: same as Side, as shut
Side
  Menu
    Me: button, only in open
    Ask: button "Ask", only in shut
  Again: same as Side.Menu, as open`;
  const text = after(app, "Side", true)[0];
  expect(text).toContain("    Menu\n      Me: button, only in open\n");
  expect(text).toContain("    Again: same as Gate.Menu, as open\n");
});
it("doesn't ask whoever goes along in which state they see the part, or a piece of it", () => {
  const app = (extra: string): string => `Home: screen, 390 x 844
  Side
    Menu
      Me: button, only in open
      Ask: button "Ask", 64 high, only in shut
  Extra: ${extra}
  Foot
    On: picture, only in open
    Off: text "Off", only in shut
Gate: screen, 390 x 844
  Side: same as Home.Side, as shut
Other: screen, 390 x 844
  Foot: same as Home.Foot`;
  for (const extra of ["Side.Menu, as open", "Side.Menu", "Side, as open", "Side"]) {
    // And what somebody sees of something else on that page doesn't matter for this part.
    expect(after(app(`same as Home.${extra}`), "Home")[0], extra).toBe(`Gate: screen, 390 x 844
  Side
    Menu
      "Ask": button, 64 high

Other: screen, 390 x 844
  Foot
    On: picture, only in open
    "Off": text, only in shut
`);
  }
});
it("leaves a piece where it is on another page, also when it's only there in the state that goes", () => {
  // In the part, it's always there from then on. So the other page says itself when it is. And a page is always there.
  const app = `Gate: screen, 390 x 844
  Side: same as Side, as shut
Other: screen, 390 x 844
  Late: same as Side.Late
  Own: same as Side.Late, only in late
  Logo: same as Side.Box.Logo
  Foot: text "Foot"
Night: same as Side.Late
Side
  Me: text "Me", only in open
  Late: text "It's late", only in shut, only in late
  Shut: text "Shut", only in shut
  Again: same as Side.Shut
  Box: 40 high, only in shut
    Logo: picture`;
  const both = app.replace("as shut", "as shut, as late");
  expect(after(both, "Side")[0]).toBe(`Gate: screen, 390 x 844
  Side
    Late: text "It's late"
    "Shut": text
    Again: same as Gate.Shut
    Box: 40 high
      Logo: picture

Other: screen, 390 x 844
  Late: same as Gate.Late, only in shut, only in late
  Own: same as Gate.Late, only in late
  Logo: same as Gate.Logo
  "Foot": text
Night: same as Gate.Late
`);
});
it("keeps only what one sees of a part that shows a piece of itself once more", () => {
  const piece = `  Again: same as Side.Menu
  Menu
    Me: button, only in open
    Ask: button "Ask", only in shut
  Own: same as Side.Menu.Me`;
  const text = after(
    `Gate: screen, 390 x 844\n  Side: same as Side, as shut\nSide\n${piece}`,
    "Side",
  )[0];
  expect(text).toBe(`Gate: screen, 390 x 844
  Side
    Again: same as Gate.Menu
    Menu
      "Ask": button
    Own: button, only in open
`);
});
it("says no state of what is the same in each of them by now, and keeps none of what has come there", () => {
  const app = `Gate: screen, 390 x 844
  Side: same as Side, as shut, as empty
Side
  Again: same as Side.Menu
  Own: same as Side.Old.Card
  Also: same as Side.Old.Card.Nobody
  Menu
    Me: button, only in open
    Ask: button "Ask", only in shut
  Old: 40 high, only in open
    Card
      Face: picture, only in open
      Nobody: text "Nobody", only in shut
  None: text "None", only in empty`;
  expect(after(app, "Side")[0]).toBe(`Gate: screen, 390 x 844
  Side
    Again: same as Gate.Menu
    Own
      "Nobody": text
    Also: same as Gate.Nobody
    Menu
      "Ask": button
    "None": text
`);
});
it("leaves it to all others to show a form with its mistakes, because no form can say that itself", () => {
  const app = `One: screen, 390 x 844
  Form: same as Form, as wrong
Two: screen, 390 x 844
  Form: same as Form, as wrong
Form
  Mail: field
  Mistake: text "No", for Mail, only in wrong`;
  const text = after(app, "Form", true)[0];
  expect(text).toContain(
    '  Form\n    Mail: field\n    Mistake: text "No", for Mail, only in wrong\n',
  );
  expect(text).toContain("  Form: same as One.Form, as wrong\n");
});
it("leaves each part in there as one has seen it, when only that stays", () => {
  const app = `Gate: screen
  Side: same as Side, as shut, as empty
Side
  Own: same as Card, as open
  Card: same as Card
  Foot: same as Foot
  Head: same as Head
Card
  In: text "Come in", only in open
  Out: text "It's late", only in shut
Foot
  Row: link, many, only in filled
  None: text "Nobody", only in empty
Head
  Logo: picture`;
  expect(after(app, "Side")[0]).toContain(`Gate: screen
  Side
    Own: same as Card, as open
    Card: same as Card, as shut
    Foot: same as Foot, as empty
    Head: same as Head
Card
`);
});
it("passes on in which state one always sees a part", () => {
  const app = SIGNED.replace("Card: 200 x 90", "Stub: same as Card, as signed out\nCard: 200 x 90");
  const some = app.replace("  Main: rest\nWelcome", "  Main: same as Stub, rest\nWelcome");
  expect(after(some, "Stub")[0]).toContain("  Main: same as Card, as signed out, rest\n");
});

it("keeps what is wrong with a field for when something is, in whatever page gets the form", () => {
  const form = `    Mail: field
    Mail mistake: text "No", for Mail, only in wrong
    Late: text "Too late", for Mail, only in late, only in wrong
`;
  const pages = ["One", "Two"].map((name) => `${name}: screen, 390 x 844\n  Form: same as Form\n`);
  const text = `${pages.join("")}Form\n${form.replaceAll("    ", "  ")}`;
  expect(after(text, "Form")[0]).toContain(`  Form\n${form}`);
});

it("drops only in wrong when a page, form or field goes while another page repeats its mistake text", () => {
  const page = `One: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong
  Late: text "Too late", for Mail, only in late, only in wrong
Two: screen, 390 x 844
  Mistake: same as One.Mistake
  Late: same as One.Late`;
  expect(after(page, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mistake: text "No"
  Late: text "Too late", only in late
`);
  expect(after(page, "One.Mail", true)[0]).toBe(`One: screen, 390 x 844

Two: screen, 390 x 844
  Mistake: text "No"
  Late: text "Too late", only in late
`);
  const form = `One: screen, 390 x 844
  Form
    Mail: field
    Mistake: text "No", for Mail, only in wrong
    Late: text "Too late", for Mail, only in late, only in wrong
Two: screen, 390 x 844
  Mistake: same as One.Form.Mistake
  Late: same as One.Form.Late`;
  expect(after(form, "One.Form", true)[0]).toBe(`One: screen, 390 x 844

Two: screen, 390 x 844
  Mistake: text "No"
  Late: text "Too late", only in late
`);
});

it("picks a plain repeater as home without leaking only in wrong or another repeater's state", () => {
  const app = `One: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong
Two: screen, 390 x 844
  Mistake: same as One.Mistake, only in empty
Three: screen, 390 x 844
  Mistake: same as One.Mistake`;
  expect(after(app, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mistake: same as Three.Mistake, only in empty

Three: screen, 390 x 844
  Mistake: text "No"
`);
});

it("drops only in wrong when pouring a mistake text into or out of a top-level part", () => {
  const topMistake = `One: screen, 390 x 844
  Mail: field
Two: screen, 390 x 844
  Mistake: same as Mail mistake
Mail mistake: text "No", for One.Mail, only in wrong`;
  expect(after(topMistake, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mistake: text "No"
`);
  const topPart = `One: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong
Shared: same as One.Mistake`;
  expect(after(topPart, "One", true)[0]).toBe(`Shared: text "No"
`);
});

it("drops repeater-owned only in wrong after keepOnly or direct state overrides once the field is gone", () => {
  const kept = `One: screen, 390 x 844
  Mail: field
  Card
    Mistake: text "No", for Mail, only in shut, only in wrong
    Open: text "Open", only in open
Two: screen, 390 x 844
  Card: same as One.Card, as shut
Three: screen, 390 x 844
  Mistake: same as One.Card.Mistake`;
  expect(after(kept, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Card
    Mistake: text "No"

Three: screen, 390 x 844
  Mistake: same as Two.Mistake, only in shut
`);
  const repeatedWrong = `One: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong
Two: screen, 390 x 844
  Mistake: same as One.Mistake, only in wrong`;
  expect(after(repeatedWrong, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mistake: text "No"
`);
  const sharedWrong = `One: screen, 390 x 844
  Mail: field
Two: screen, 390 x 844
  Mistake: same as Shared, only in wrong
Shared: text "Mail", for One.Mail`;
  expect(after(sharedWrong, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mistake: same as Shared
Shared: text "Mail"
`);
});

it("keeps for and only in wrong when a surviving page repeats both field and mistake, and keeps box-level wrong", () => {
  const sharedForm = `One: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong
Two: screen, 390 x 844
  Mail: same as One.Mail
  Mistake: same as One.Mistake
Three: screen, 390 x 844
  Mistake: same as One.Mistake`;
  expect(after(sharedForm, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Mail: field
  Mistake: text "No", for Mail, only in wrong

Three: screen, 390 x 844
  Mistake: same as Two.Mistake
`);
  const boxWrong = `One: screen, 390 x 844
  Banner: text "Oops", only in wrong
Two: screen, 390 x 844
  Banner: same as One.Banner`;
  expect(after(boxWrong, "One", true)[0]).toBe(`Two: screen, 390 x 844
  Banner: text "Oops", only in wrong
`);
});

it("leaves what a page has borrowed on top of it, and a menu at its button", () => {
  const app = `Desk: screen, 1280 x 800
  Head: row, 60 high
    Title: title "Desk", rest
    User: button
  Users: 200 wide, over Desk, below User, right
    Out: button
  Sure: 300 wide, over Desk, middle
    Yes: button
Menu: same as Desk.Users
Phone: screen, 390 x 844
  Top: same as Desk.Head
  Users: same as Desk.Users
  Sure: same as Desk.Sure
Watch: screen, 200 x 200
  Top: same as Desk.Head
  Users: same as Phone.Users
`;
  expect(after(app, "Desk")[0]).toBe(`Menu: same as Phone.Users

Phone: screen, 390 x 844
  Top: 60 high, row
    Title: title "Desk", rest
    User: button
  Users: 200 wide, over Phone, right, below User
    Out: button
  Sure: 300 wide, over Phone, middle
    Yes: button

Watch: screen, 200 x 200
  Top: same as Phone.Top
  Users: same as Phone.Users
`);
  // It lies over what it lay over before, when that comes along. And whoever says a place of their own keeps it.
  const own = `Phone: screen, 390 x 844
  Own: button
  Main: same as Desk.Main
  Kinds: same as Desk.Kinds
  Users: same as Desk.Users, over Phone, above Own
Desk: screen, 1280 x 800
  Main: rest
    Kind: button
    User: button
  Kinds: 200 wide, over Desk.Main, below Kind
  Users: 200 wide, over Desk, below User
`;
  expect(after(own, "Desk")[0]).toBe(`Phone: screen, 390 x 844
  Own: button
  Main: rest
    Kind: button
    User: button
  Kinds: 200 wide, over Main, below Kind
  Users: 200 wide, over Phone, above Own
`);
  // Only the page can have it here, because it doesn't scroll. And a page lies on nothing.
  const lists = `Desk: screen, 1280 x 800
  Users: 200 wide, over Desk
    Out: button
List: same as Desk.Users
Phone: screen, 390 x 844
  Users: same as Desk.Users, scrolls
`;
  expect(after(lists, "Desk", true)[0]).toBe(`List: 200 wide
  Out: button

Phone: screen, 390 x 844
  Users: same as List, scrolls, over Phone
`);
});

it("takes along what a part repeats itself, and lets go of what stays behind", () => {
  const app = `Desk: screen
  Icon: picture, 24 x 24
  List: 300 high
    Icon: same as Desk.Icon
    Menu: 100 x 100, over Desk
  Hint: 40 high, over Desk.List
Phone: screen
  List: same as Desk.List
  Old: same as Phone.List
`;
  expect(after(app, "Desk")[0]).toBe(`Phone: screen
  List: 300 high
    Icon: picture, 24 x 24
    Menu: 100 x 100, over Phone
  Old: same as Phone.List
`);
  // Only the list goes. What lay over it lies over the page now.
  expect(after(app, "Desk.List")[0]).toBe(`Desk: screen
  Icon: picture, 24 x 24
  Hint: 40 high, over Desk

Phone: screen
  List: 300 high
    Icon: same as Desk.Icon
    Menu: 100 x 100, over Phone
  Old: same as Phone.List
`);
});

it("gives everything in a page to a box that shows all of it", () => {
  const app = `Small: screen, 390 x 844
  Bar: 56 high, row
    Back: button
  List: rest, scrolls
  Menu: 200 wide, over List, top left
  Sure: 300 wide, over Small, middle, only in asks
Show: screen, 1280 x 800
  Phone: same as Small, middle
Back -> Small: goes there
Show -> Small: shows it
`;
  // In there it isn't a screen any more, and a plain box has a rim.
  expect(after(app, "Small", true)).toEqual([
    `Show: screen, 1280 x 800
  Phone: 390 x 844, middle
    Bar: 56 high, row
      Back: button
    List: rest, scrolls
    Menu: 200 wide, over List, top left
    Sure: 300 wide, over Phone, middle, only in asks

Back -> Phone: goes there
Show -> Phone: shows it
`,
    'Everything on "Small" stands on "Show" now, where it\'s still needed.',
  ]);
});

it("leaves a screen a screen when another page shows it, too", () => {
  const app = `Desk: screen, 1280 x 800, row
  Side: 280 wide
    User: over Desk, bottom
  Main: rest
Wall: screen, 1280 x 800
  Big: same as Desk
Again: same as Desk
Menu: same as Desk.Side, 300 wide
Main -> Again: goes there
`;
  expect(after(app, "Desk")).toEqual([
    `Wall: screen, 1280 x 800
  Big: same as Again

Again: screen, 1280 x 800, row
  Side: 280 wide
    User: over Again, bottom
  Main: rest
Menu: same as Again.Side, 300 wide

Main -> Again: goes there
`,
    'Everything on "Desk" stands on "Again" now, where it\'s still needed.',
  ]);
});

it("gives a page that shows a part of another one its own", () => {
  const app = `Desk: screen, 1280 x 800, row
  Side: button, 280 wide, right
    Home: link
    User: over Desk, bottom
  Main: rest
Menu: same as Desk.Side, 300 wide
Phone: screen, 390 x 844
  Side: same as Desk.Side
Home -> Desk.Side: opens it
Menu -> Desk: goes there
`;
  expect(after(app, "Desk")).toEqual([
    `Menu: button, 300 wide, right
  Home: link
  User: over Menu, bottom

Phone: screen, 390 x 844
  Side: same as Menu, 280 wide

Home -> Menu: opens it
`,
    'Its Side stands on "Menu" now.',
  ]);
});

it("gives a dialog that others need all that it needs itself", () => {
  const app = `Desk: screen, 1280 x 800, row
  Main: rest
    World: 300 high
    Foot: 40 high
  Start: 380 wide, over Desk, middle
    Small: same as Desk.Main
    "Play": button
Phone: screen, 390 x 844
  World: same as Desk.Main.World, only in playing
  Start: same as Desk.Start, over Phone, middle
`;
  expect(after(app, "Desk")).toEqual([
    `Phone: screen, 390 x 844
  World: same as Small.World, only in playing
  Start: 380 wide, over Phone, middle
    Small: rest
      World: 300 high
      Foot: 40 high
    "Play": button
`,
    'Its Start stands on "Phone" now.',
  ]);
});

it("doesn't mind what the deleted page repeats itself", () => {
  const app = `Desk: screen
  Side: 200 high
  Twin: same as Phone.Side
Phone: screen
  Side: same as Desk.Side
  Third: same as Desk.Twin
`;
  const text = `Phone: screen
  Side: 200 high
  Third: same as Phone.Side
`;
  expect(after(app, "Desk")).toEqual([text, 'Its Side stands on "Phone" now.']);
});

it("says only what goes together", () => {
  const app = `Desk: screen "Hi", 1280 x 800
  Main: rest
    Hello: title
Phone: screen, 390 x 844
  Main: same as Desk.Main, 60 high
Wall: screen, 1280 x 800
  Small: same as Desk
`;
  // On a page, the rest comes before a size. And in another page, a screen has no words.
  expect(after(app, "Desk", true)[0]).toBe(`Phone: screen, 390 x 844
  Main: same as Wall.Main, 60 high

Wall: screen, 1280 x 800
  Small: 1280 x 800
    Main: rest
      Hello: title
`);
  expect(after(app.split("Wall")[0] ?? "", "Desk")[0]).toBe(`Phone: screen, 390 x 844
  Main: rest
    Hello: title
`);
});

/** Two people at one board, and whoever comes first with their stroke. */
function race(first: "Ada" | "Ben"): void {
  const text = `Desk: screen
  Side: 200 high
  Main: 300 high

Phone: screen
  Side: same as Desk.Side
`;
  const beside = { places: { Desk: [0, 0], Phone: [500, 0] } } as const;
  const room = new Room({ n: 0, text, beside }, () => 0);
  const [ada, ben] = ["Ada", "Ben"].map((name) => new Copy(name, room.start())) as [Copy, Copy];
  const box = { name: "Main", same: "Desk.Main" };
  ben.make([{ do: "add", into: "Phone", box }]);
  ada.make(away(ada.shown, "Desk").changes, { places: { Desk: null } }, { whole: true });
  const said: (string | undefined)[] = [];
  // Both are on their way before anybody hears of the other one.
  const all = [ada, ben].map((copy) => ({ copy, sent: copy.next() as Sent }));
  for (const { copy, sent } of first === "Ada" ? all : all.reverse()) {
    const { stroke, wrong } = room.take(sent, { id: copy.page, name: copy.page });
    if (stroke) {
      [ada, ben].forEach((one) => said.push(one.hear(stroke)));
    }
    copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
    said.push(...wrong);
  }
  for (const { shown, places } of [ada, ben]) {
    expect(writeText(shown)).toBe(writeText(room.tree));
    expect(places).toEqual(room.places);
  }
  expect(room.places.get("Phone")).toEqual([500, 0]);
  if (first === "Ben") {
    // Somebody needs more of the page now. So all of it stays, also the part that would have gone to them.
    expect(writeText(room.tree)).toBe(`${text}  Main: same as Desk.Main\n`);
    expect(room.places.get("Desk")).toEqual([0, 0]);
    expect(said).toContain("\"Desk\" can't go, because it's still needed by Phone.Main");
  } else {
    expect(room.tree.boxes.map(({ name }) => name)).toEqual(["Phone"]);
  }
}
it("keeps a page as it is when somebody begins to use a part of it in the same moment", () => {
  race("Ben");
  race("Ada");
});

it.each([1, 2, 3, 4])("deletes all pages in any order: %i", (first) => {
  for (let seed = first; seed <= 20; seed += 4) {
    let tree = APP;
    for (const { name } of new Dice(seed).shuffle(APP.boxes)) {
      tree = deleted(tree, name);
    }
    expect(tree).toEqual({ boxes: [], arrows: [] });
  }
});

it("deletes any box of an app", () => {
  const dice = new Dice(8);
  let tree = APP;
  for (let k = 0; k < 200; k++) {
    const { path } = dice.pick(entries(tree));
    const next = deleted(tree, path);
    // It goes on from there, and now and then from the beginning.
    tree = k % 10 === 0 ? APP : next;
  }
});

it("keeps all looks when many more boxes repeat something", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const dice = new Dice(seed);
    const parts = entries(APP).filter(({ parent }) => parent);
    const tops = parts.filter(({ box }) => box.over !== undefined);
    let tree = APP;
    for (let k = 0; k < 12; k++) {
      const { path, box: part } = dice.pick(dice.next() < 0.3 ? tops : parts);
      const box = { name: `Same ${k}`, same: path };
      // What lies on top stands in a page, and isn't one.
      const isTop = part.over !== undefined;
      const homes = isTop
        ? APP.boxes.map(({ name }) => name)
        : entries(tree).map((one) => one.path);
      const into = isTop || dice.next() < 0.6 ? dice.pick(homes) : "";
      tree = change(tree, [{ do: "add", into, box }]).tree;
    }
    for (let k = 0; k < 8; k++) {
      const needed = entries(tree).flatMap(({ box }) => (box.same === undefined ? [] : [box.same]));
      const path = dice.pick(needed);
      tree = deleted(tree, dice.next() < 0.5 ? path : (path.split(".")[0] ?? path));
    }
  }
});

it("lets two people delete the two boxes of a row in the same moment", () => {
  const text = `Home: screen
  Row: row
    One: 40 high
    Two: 40 high
  Three: 40 high
`;
  for (const [first, second] of [
    ["One", "Two"],
    ["Two", "One"],
  ]) {
    const room = new Room({ n: 0, text, beside: {} }, () => 0);
    const [ada, ben] = ["Ada", "Ben"].map((name) => new Copy(name, room.start())) as [Copy, Copy];
    // With only one box left in it, the row goes, and the other box stands without it. That one is gone as well.
    ada.make(gone(ada.shown, `Home.Row.${first}`).changes);
    ben.make(gone(ben.shown, `Home.Row.${second}`).changes);
    for (const { copy, sent } of [ada, ben].map((one) => ({
      copy: one,
      sent: one.next() as Sent,
    }))) {
      const { stroke, wrong } = room.take(sent, { id: copy.page, name: copy.page });
      [ada, ben].forEach((one) => stroke && one.hear(stroke));
      copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
    }
    for (const tree of [room.tree, ada.shown, ben.shown]) {
      expect(writeText(tree)).toBe("Home: screen\n  Three: 40 high\n");
    }
  }
});

it("deletes any box of any drawing", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const dice = new Dice(seed);
    let tree = anyTree(dice, seed);
    while (tree.boxes.length > 0) {
      tree = deleted(tree, dice.pick(entries(tree)).path, true);
    }
  }
});

/** What is drawn, and where each page lies. */
interface Laid {
  readonly tree: Tree;
  readonly places: ReadonlyMap<string, readonly [number, number]>;
}
function expectSame(is: Laid, meant: Laid, what: string): void {
  expect(equal(is.tree, meant.tree), what).toBe(true);
  expect(is.places, what).toEqual(meant.places);
}
/** Somebody at a board on a server. Each page lies somewhere. */
class Seat {
  private readonly room: Room;
  private readonly copy: Copy;

  constructor(tree: Tree) {
    // A page can come before or after one that shows it, also in this list.
    const places = tree.boxes.map(({ name }, k) => [name, [k * 500, k]] as const).reverse();
    const beside = { places: Object.fromEntries(places) };
    this.room = new Room({ n: 0, text: writeText(tree), beside }, () => 0);
    this.copy = new Copy("Ada", this.room.start());
  }
  get now(): Laid {
    return { tree: this.copy.shown, places: new Map(this.copy.places) };
  }
  /** Does something, and says what one sees right away. Once the server has answered, it's still the same. */
  does(what: string, something: (copy: Copy) => void): Laid {
    something(this.copy);
    const { now } = this;
    for (let sent = this.copy.next(); sent; sent = this.copy.next()) {
      const { stroke, wrong } = this.room.take(sent, { id: "Ada", name: "Ada" });
      expect(wrong, what).toEqual([]);
      if (stroke) {
        this.copy.hear(stroke);
      }
      this.copy.ack(sent.id, { ...(stroke && { n: stroke.n }), wrong });
    }
    expectSame(this.now, now, `${what}, and it has arrived`);
    expectSame(this.room, now, `${what}, on the server`);
    return now;
  }
  /** Deletes a box, takes that back, and does it again. */
  deletes(path: string): void {
    const before = this.now;
    const beside = before.places.has(path) ? { places: { [path]: null } } : undefined;
    const left = this.does(`delete ${path}`, (copy) =>
      copy.make(away(copy.shown, path).changes, beside, { whole: true }),
    );
    // No other page has gone anywhere.
    const others = [...before.places].filter(([page]) => page !== path);
    expect(left.places, `delete ${path}`).toEqual(new Map(others));
    const back = this.does(`take back: delete ${path}`, (copy) => copy.undo());
    expectSame(back, before, `take back: delete ${path}`);
    const again = this.does(`again: delete ${path}`, (copy) => copy.undo(true));
    expectSame(again, left, `again: delete ${path}`);
  }
}

it("leaves each page where it lies, and brings the deleted one back there", () => {
  for (let seed = 1; seed <= 2; seed++) {
    const seat = new Seat(APP);
    for (const { name } of new Dice(seed).shuffle(APP.boxes)) {
      seat.deletes(name);
    }
  }
  for (let seed = 1; seed <= 100; seed++) {
    const dice = new Dice(seed);
    const seat = new Seat(anyTree(dice, seed));
    while (seat.now.tree.boxes.length > 0) {
      seat.deletes(dice.pick(entries(seat.now.tree)).path);
    }
  }
});

it("tells an agent of a deleted page in one sentence while still taking all of it back", () => {
  const text = `Desk: screen, 390 x 844
  Side: 200 high
  Main: 300 high

Phone: screen, 390 x 844
  Side: same as Desk.Side

Cart: screen, 390 x 844
  Side: same as Desk.Side
  Main: same as Desk.Main
`;
  const beside = { places: { Desk: [0, 0], Phone: [500, 0], Cart: [1000, 0] } } as const;
  const room = new Room({ n: 0, text, beside }, () => 0);
  const { changes } = away(room.tree, "Desk");
  const { stroke, wrong } = room.take(
    {
      id: "del-desk",
      page: "ada",
      at: 0,
      changes,
      beside: { places: { Desk: null } },
      whole: true,
    },
    { id: "ada", name: "Ada" },
  );
  expect(wrong).toEqual([]);
  expect(stroke?.n).toBe(1);
  const [kept] = room.since(0);
  expect(kept?.says).toEqual([
    'Desk is gone, and its Side stands on "Phone" now, and its Main on "Cart"',
  ]);
  expect(room.since(0).flatMap(({ says, did }) => says ?? did.map((one) => one.says))).toEqual([
    'Desk is gone, and its Side stands on "Phone" now, and its Main on "Cart"',
  ]);
  // The full steps remain in `did`, so pins and history follow handed-over parts onto their new pages.
  expect((kept?.did.length ?? 0) > 1).toBe(true);
  expect(room.follow("Desk.Side", 0)).toEqual({ on: "Phone.Side" });
  expect(room.follow("Desk.Main", 0)).toEqual({ on: "Cart.Main" });
  const plan = room.undo("ada");
  expect(plan).toBeDefined();
  if (plan) {
    room.take(
      {
        id: "undo-desk",
        page: "ada",
        at: room.n,
        changes: plan.changes,
        beside: plan.beside,
        undoes: plan.undoes,
      },
      { id: "ada", name: "Ada" },
    );
  }
  expect(writeText(room.tree)).toBe(text);
  expect(room.places.get("Desk")).toEqual([0, 0]);

  const three = `Home: screen, 390 x 844
  Side: 200 high
  Main: 300 high
  Foot: 80 high

Cart: screen, 390 x 844
  Side: same as Home.Side

Help: screen, 390 x 844
  Main: same as Home.Main

Shop: screen, 390 x 844
  Foot: same as Home.Foot
`;
  const multi = new Room(
    {
      n: 0,
      text: three,
      beside: { places: { Home: [0, 0], Cart: [500, 0], Help: [1000, 0], Shop: [1500, 0] } },
    },
    () => 0,
  );
  multi.take(
    {
      id: "del-home",
      page: "ada",
      at: 0,
      changes: away(multi.tree, "Home").changes,
      beside: { places: { Home: null } },
      whole: true,
    },
    { id: "ada", name: "Ada" },
  );
  expect(multi.since(0)[0]?.says).toEqual([
    'Home is gone, and its Side stands on "Cart" now, its Main on "Help", and its Foot on "Shop"',
  ]);
});
