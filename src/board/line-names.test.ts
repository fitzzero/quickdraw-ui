// An agent reads the name of a page in our answers just as somebody has written it: "Checkout → Paid is now below Home". So the next
// line can say it like that, too, without the quotes that the short text has around such an arrow.
import { describe, expect, it } from "vitest";
import { tellBoard } from "#board/lines";
import { pasted } from "#board/paste";
import type { ActiveNote } from "#board/room";
import { change } from "#bones/lines";
import { readText } from "#bones/text";

const TEXT = `Home: screen
  Save: button "Save"

"“Checkout”""": screen

Checkout "→" Paid: screen
  Total: text "5"

Shop: screen

Home -> Shop: opens
`;
/** Does some lines at a board, as `docs/server.md` does them, and gives back all the sentences. */
function tell(lines: string, text = TEXT, says?: string) {
  const { tree } = readText(text);
  const places = new Map(tree.boxes.map(({ name }, k) => [name, [k * 500, 0] as const]));
  const notes: ActiveNote[] = says === undefined ? [] : [{ id: "note", says, at: [0, -100] }];
  const lies = { tree, places, notes, sizeOf: () => ({ wide: 390, high: 844 }) };
  const { others, did, wrong } = tellBoard(lies, lines, () => "new");
  const drawn = change(tree, others);
  return {
    did: [...did, ...drawn.did.map((one) => one.says)],
    wrong: [...wrong, ...drawn.wrong].map(({ what }) => what),
  };
}
const done = (...did: readonly string[]) => ({ did, wrong: [] });

describe("a name with an arrow in it, as an answer says it", () => {
  it.each([
    ["set Checkout → Paid: below Home", "Checkout → Paid is now below Home"],
    ["move Checkout → Paid below Home", "Checkout → Paid is now below Home"],
    ["put Checkout → Paid: below Home", "Checkout → Paid is now below Home"],
    ["set Checkout → Paid: 400 wide", "Checkout → Paid: 400 wide"],
    ['set Checkout → Paid.Total: "6"', 'Total: text "6" (was text "5")'],
    ['set Checkout → Paid > Total: "6"', 'Total: text "6" (was text "5")'],
    ["rename Checkout → Paid: Paid", "Checkout → Paid is now called Paid"],
    ["move Checkout → Paid.Total: into Home", "Total is now in Home, after Save"],
    ["add Checkout → Paid.New: button", "new New: button, in Checkout → Paid"],
    ["add Checkout → Paid too: screen, below Home", "Checkout → Paid too is now below Home"],
    ["Checkout → Paid -> Shop: opens", "new arrow Checkout → Paid -> Shop: opens"],
    ["connect Checkout → Paid -> Home", "new arrow Checkout → Paid -> Home"],
    ["swap Shop and Checkout → Paid", "Shop is now at the top level, after “Checkout”"],
    ["remove Checkout → Paid", "Checkout → Paid is gone, with 1 box in it"],
    ["- delete Checkout → Paid.Total", "Total is gone"],
    ["`remove Checkout → Paid.Total`", "Total is gone"],
  ])("%s", (line, says) => {
    expect(tell(line)).toMatchObject({ did: expect.arrayContaining([says]), wrong: [] });
  });

  it("is one from the line on that gives it", () => {
    expect(tell("rename Shop: Shop → there\nset Shop → there: 400 wide")).toEqual(
      done("Shop is now called Shop → there", "Shop → there: 400 wide"),
    );
  });

  it("is no name where the line means an arrow as it stands", () => {
    const text = `${TEXT}\nHome "→" Shop: screen\n  Note\n`;
    expect(tell("Home → Shop: goes", text)).toEqual(
      done("the arrow Home -> Shop: goes (was: opens)"),
    );
    expect(tell("remove Home → Shop", text)).toEqual(done("the arrow Home -> Shop is gone"));
    // There is no such arrow any more, so only the page can be meant. But this word is only about arrows.
    const without = text.replace("Home -> Shop: opens\n", "");
    expect(tell("remove Home → Shop", without)).toEqual(
      done("Home → Shop is gone, with 1 box in it"),
    );
    expect(tell("disconnect Home → Shop", without)).toEqual({
      ...{ did: [], wrong: ["there is no arrow Home -> Shop"] },
    });
    expect(tell("remove Checkout → Done")).toEqual({
      ...{ did: [], wrong: ['no box is called "Checkout"'] },
    });
  });

  it("stays in a sentence as somebody has written it", () => {
    for (const [open, close] of ['""', "“”", "„“", "‘’"] as const) {
      const said = `${open}See Checkout → Paid first${close}`;
      expect(tell(`write ${said}: above Home`)).toEqual(
        done('wrote "See Checkout → Paid first" above Home'),
      );
    }
    expect(tell('remove "Checkout → Paid"', TEXT, "Checkout → Paid")).toEqual(
      done('"Checkout → Paid" is gone'),
    );
  });
});

describe("a name that begins and ends with curly quotes", () => {
  it.each([
    ["set “Checkout”: below Home", "“Checkout” is now below Home"],
    ["remove “Checkout”", "“Checkout” is gone"],
    ["rename “Checkout”: Paid", "“Checkout” is now called Paid"],
    // And as the short text says it.
    ['set "“Checkout”""": below Home', "“Checkout” is now below Home"],
    ['set Home: below "“Checkout”"""', "Home is now below “Checkout”"],
    ['move "“Checkout”""" below Home', "“Checkout” is now below Home"],
    ['remove "“Checkout”"""', "“Checkout” is gone"],
    ['rename "“Checkout”""": Paid', "“Checkout” is now called Paid"],
  ])("%s", (line, says) => {
    expect(tell(line)).toEqual(done(says));
  });

  it("isn't meant when somebody has said just that on the board, because then these are quotes", () => {
    expect(tell("remove “Checkout”", TEXT, "Checkout")).toEqual(done('"Checkout" is gone'));
    expect(tell('remove "“Checkout”"""', TEXT, "Checkout")).toEqual(done("“Checkout” is gone"));
  });
});

it("is also one when somebody pastes such a line on the board", () => {
  const { tree } = readText(TEXT);
  const lies = { tree, places: new Map(), notes: [], sizeOf: () => ({ wide: 390, high: 844 }) };
  const paste = (text: string) => pasted(lies, text, { at: [0, 2000] }, () => "new");
  for (const box of ["Checkout → Paid", "“Checkout”"]) {
    const changes = [{ do: "remove", box }];
    expect(paste(`remove ${box}`)).toMatchObject({ changes });
    const wider = [{ do: "set", box, facts: { wide: 400 } }];
    expect(paste(`set ${box}: 400 wide`)).toMatchObject({ changes: wider });
  }
});

it("still says what is missing in a line", () => {
  expect(tell('remove "Words').wrong).toEqual(['write `remove "Words"`']);
  expect(tell('put "Words: below Home').wrong).toEqual(["missing closing quote"]);
  expect(tell('set Home: below "Words').wrong).toEqual(["missing closing quote"]);
});
