import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  field,
  picture,
  row,
  screen,
  text,
  title,
  toggle,
} from "#draw/index";
import { type Page, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { larger } from "#skin/skin";
import { colors, hands } from "#twin/colors";
import { inLetters } from "#twin/ahead";
import { sizes } from "#twin/css";
import { SHOWS } from "#twin/shown";

const all = drawing({
  Home: screen({
    Head: row({ Name: text("Home").rest, Find: field("Find").rest, Dark: toggle("Dark") }),
    List: column.rest.scrolls({ Line: row.many({ Photo: picture, Go: button("Go") }) }),
    Strip: row.scrolls({ Card: column.many.wide(200)({ Space: box }) }),
    Note: column.over("Home").at("bottom")({ Ok: button("Ok") }),
  }),
});
const page: Page = prepare(all, "Home", bones);

/** Every declaration of a style sheet by its property. */
const properties = (sheet: string): readonly string[] =>
  [...sheet.matchAll(/[{;]([a-z-]+):/g)].map(([, name = ""]) => name);
/** What the first rule for a box says. */
function ruleFor(one: Page, name: string): string {
  const { id } = one.cells.find(({ box: { name: own } }) => own === name) ?? {};
  return sizes(one).match(new RegExp(`^\\.b${id}\\{(.*?)\\}`, "m"))?.[1] ?? "";
}
const COLORS = /^(color|background|box-shadow|text-shadow|outline-color|scrollbar-color|opacity)$/;

it("keeps sizes and colors apart, so nothing moves when the colors go", () => {
  const others = properties(hands(page) + colors(page)).filter((name) => !COLORS.test(name));
  expect(others).toEqual([]);
  // Without the colors, nothing can be seen.
  const named = [...sizes(page).matchAll(/[{;](?:color|background):([^;}]+)/g)];
  expect(new Set(named.map(([, color]) => color))).toEqual(
    new Set(["transparent", "inherit", "none"]),
  );
});

it("leaves to the browser what only a browser can draw, also without the colors", () => {
  const always = hands(page);
  expect(always).toMatch(/:focus-visible\{outline-color:/);
  // Marked words get their color from the page. Older browsers need a rule for each element.
  expect(always).toMatch(/^\.qd::selection\{background:/m);
  expect(always).toMatch(/^@supports not [^{]+\{\.qd ::selection\{background:/m);
  expect(always).toMatch(/>\.v\{scrollbar-color:/);
  const { id } = page.cells.find(({ box: { name } }) => name === "Find") ?? {};
  expect(always).toContain(`.b${id}:focus-within{color:`);
  // A field that nobody types in is drawn by the engine.
  expect(always).not.toContain(`.b${id}{`);
});

it("shows a field that nobody can use wherever it says so, also with the focus", () => {
  const form = drawing({
    Home: screen({
      Name: field("Name"),
      Say: field("Say").lines(3),
      // Where two share the rest, a field stands one step inside of its box.
      Bar: row({ Find: field("Find").rest, Hint: text("Hi").rest }),
    }),
  });
  const off = { fill: 0x111111ff, edge: 0x222222ff, ink: 0x333333ff };
  const skin = { ...bones, kinds: { field: { ...bones.kinds.field, off } } };
  const one = prepare(form, "Home", skin);
  const idOf = (name: string): number | undefined =>
    one.cells.find(({ box: { name: own } }) => own === name)?.id;
  const is = ":is(:disabled,[aria-disabled=true])";
  for (const [name, state, hint] of [
    ["Name", is, `${is}::placeholder`],
    ["Say", `:has(>${is})`, `:has(>${is}) ::placeholder`],
    ["Find", `:has(>${is})`, `:has(>${is}) ::placeholder`],
  ] as const) {
    const me = `.b${idOf(name)}`;
    const sheet = colors(one);
    expect(sheet, name).toContain(
      `${me}${state}{background:#111111ff;color:#333333ff;box-shadow:inset 0 0 0 1px #222222ff}`,
    );
    expect(sheet, name).toContain(`${me}${hint}{color:#333333ff}`);
    // Then the browser draws the words by itself, also while the engine draws all others.
    const typing = `${me}:focus-within`;
    expect(hands(one), name).toContain(`${typing}${state},${typing}${hint}{color:#333333ff}`);
  }
});

it("has no rule that makes a browser look at the whole page for each new row", () => {
  // `a ~ b` and `a + b` do that when both sides can be any element.
  expect(`${sizes(page)}${hands(page)}${colors(page)}`).not.toMatch(/[~+][^{}]*\{/);
});

it("lets the browser follow the rule for sizes of a drawing", () => {
  const rule = (name: string): string => ruleFor(page, name);
  expect(rule("Home")).toMatch(/^position:absolute;inset:0;display:flex;flex-direction:column/);
  // Across, a box fills. Along, it's as big as its content.
  expect(rule("Head")).toContain("align-self:stretch;flex:none");
  expect(rule("List")).toContain("flex:1000000 1 0%;min-height:0");
  // What lies on top sits at its side, and is never higher than what it lies over.
  expect(rule("Note")).toContain("max-height:100%;flex:none;margin-top:auto");
});

it("lets a button and its like stand in the middle of a row, and fill the width of a column", () => {
  for (const name of ["Find", "Dark"]) {
    expect(ruleFor(page, name), name).toContain("align-self:center");
    expect(ruleFor(page, name), name).toContain("max-height:100%");
  }
  expect(ruleFor(page, "Name")).toContain("align-self:stretch");
  expect(ruleFor(page, "Ok")).toContain("align-self:stretch");
});

it("scrolls the way the boxes follow each other", () => {
  const rules = sizes(page);
  // Both List and Note scroll down: Note lies on top without a scroller of its own.
  expect(rules.match(/overflow:hidden auto;overscroll/g)).toHaveLength(2);
  expect(rules.match(/overflow:auto hidden;overscroll/g)).toHaveLength(1);
  // The player keeps what one sees in its place. A browser with a way of its own stays out of that.
  expect(rules).toMatch(/overflow:hidden auto;[^}]*overflow-anchor:none/);
  // And Chrome gives it a layer of its own, so it never shows old rows at a new place.
  expect(rules).toMatch(/overflow:hidden auto;[^}]*will-change:scroll-position/);
});

it("lets a field grow by itself, and holds back its words at the last line", () => {
  const notes = drawing({
    Notes: screen({
      Six: field("Six").lines(6),
      Bar: row({ Say: field("Say").rest.linesUpTo(5), Go: button("Go").at("bottom") }),
    }),
  });
  const long = prepare(notes, "Notes", bones);
  const { padY, words } = long.cells.find(({ box: { name } }) => name === "Say")?.look ?? {};
  // The box has the size, and the field in it all the room there.
  const six = `height:${(padY ?? 0) * 2 + 6 * (words?.line ?? 0)}px`;
  expect(ruleFor(long, "Six")).toContain(six);
  expect(ruleFor(long, "Say")).not.toMatch(/padding|[; ]height/);
  // On paper, it opens for all that stands in it.
  const { id } = long.cells.find(({ box: { name } }) => name === "Six") ?? {};
  const [rules, paper] = [sizes(long), `@media print{.b${id}{height:auto;min-${six}}}`];
  expect(rules).toContain(paper);
  const grows = `field-sizing:content;max-height:${(padY ?? 0) * 2 + 5 * (words?.line ?? 0)}px`;
  expect(rules.match(/field-sizing:content;[^}]+/g)).toEqual([grows]);
  // An empty one is one line high, however much its hint says.
  expect(rules.match(/::placeholder\{white-space:nowrap\}/g)).toHaveLength(1);
  // Words in the middle would jump with every new line.
  expect(rules).not.toMatch(/>\.in\{[^}]*align-content/);
});

it("lets names wrap on paper that code gives a place on the screen", () => {
  const words = row({ Name: button.many.placed, Tag: text.many });
  const names = prepare(drawing({ Home: screen({ Words: words }) }), "Home", bones);
  const idOf = (name: string): number | undefined =>
    names.cells.find((cell) => cell.box.name === name)?.id;
  const [placed, other] = [idOf("Name"), idOf("Tag")];
  const [rules, wraps] = [sizes(names), "{flex:0 1 auto;min-width:0;flex-wrap:wrap}"];
  expect(rules).toContain(`@media print{.b${placed}${wraps}}`);
  expect(rules).not.toContain(`.b${other}${wraps}`);
});

it("lets a whole page scroll", () => {
  const long = prepare(drawing({ Long: screen.scrolls({ Note: box }) }), "Long", bones);
  // The last one counts. With `relative`, the page would be as high as everything in it.
  const places = [...ruleFor(long, "Long").matchAll(/position:(\w+)/g)].map(([, place]) => place);
  expect(places.at(-1)).toBe("absolute");
});

it("lays the edge of a picture over that, and says how its letter looks", () => {
  const tree = drawing({
    Home: screen({
      Face: picture.wide(40).high(40),
      Two: row({ Left: picture.rest, Right: picture.rest }),
      Frame: picture.column({ Go: button("Go") }),
    }),
  });
  const one = prepare(tree, "Home", bones);
  const [rules, dyes] = [sizes(one), colors(one)];
  const idOf = (name: string): number =>
    one.cells.find(({ box: { name: own } }) => own === name)?.id ?? -1;
  // A picture can only lie on its box when that has a place of its own. So the engine draws it later, too.
  expect(ruleFor(one, "Face")).toMatch(/^position:relative;/);
  expect(rules).toContain(
    `.b${idOf("Face")}[data-letter]::before{font:${bones.words.weight} 17px/22px `,
  );
  expect(rules).toContain(`.b${idOf("Face")}::after{content:"";position:absolute;inset:0;`);
  expect(rules).toMatch(new RegExp(`\\.b${idOf("Left")}>\\.in\\{[^}]*border-radius:inherit`));
  expect(dyes).toMatch(new RegExp(`\\.b${idOf("Face")}::after\\{box-shadow:inset 0 0 0 1px`));
  // Nothing stands behind it as soon as one sees it, also while the engine still waits for its own.
  expect(dyes).toContain(`.qd ${SHOWS}{background:none!important}`);
  expect(rules).toContain(`.qd ${SHOWS}::before{content:none}`);
  // Without the sheet for colors, nobody sees it, but it's there for a hand.
  expect(rules).toMatch(/\.qd img\{[^}]*opacity:0\}/);
  expect(dyes).toContain(".qd img{opacity:1}");
  // This one holds others, so it shows nothing itself.
  expect(rules).not.toContain(`.b${idOf("Frame")}::after`);
  // And a page without any picture says nothing about them.
  const plain = prepare(drawing({ Home: screen({ Go: button("Go") }) }), "Home", bones);
  expect(sizes(plain) + colors(plain)).not.toMatch(/img|data-letter|data-picture/);
});

it("shows that somebody holds down a row, but not while they press a button in it", () => {
  const tree = drawing({
    Home: screen({
      Row: row.many({ Name: text }),
      Card: row.many({ Go: button("Go") }),
      Head: row({ Name: text }),
    }),
  });
  const rules = colors(prepare(tree, "Home", bones));
  // A browser also calls the words active that somebody presses, and a link can stand in those of any row. So this says which boxes are
  // meant.
  const itself = String.raw`:is\(\[role=button\],:not\(:has\(:is\(button,a,[^)]*\):active\)\)\)`;
  const held = new RegExp(String.raw`\[data-press\]:active${itself}\{background:`, "g");
  expect(rules.match(held)).toHaveLength(2);
});

it("centers the lines of a text or title in the middle, and leaves one at the right alone", () => {
  const tree = drawing({
    Empty: screen({
      Heading: title("This chat is gone").at("middle"),
      Gone: text("This chat was deleted, or you are not a member of it").at("top middle"),
      Right: text("Sent a moment ago").at("top right"),
    }),
  });
  const empty = prepare(tree, "Empty", bones);
  expect(ruleFor(empty, "Heading")).toContain("text-align:center");
  expect(ruleFor(empty, "Gone")).toContain("text-align:center");
  expect(ruleFor(empty, "Right")).not.toContain("text-align:center");
});

it("lets scrollers shrink inside a capped dialog, and treats a dialog's height as a limit", () => {
  const tree = drawing({
    Home: screen({
      Ask: column.wide(320).high(480).over("Home").at("middle")({
        Head: title("Choose"),
        Choices: column.scrolls({ Item: text("One") }),
        Done: button("Done"),
      }),
    }),
  });
  const ask = prepare(tree, "Home", bones);
  expect(ruleFor(ask, "Ask")).toContain("max-height:min(480px,100%)");
  expect(ruleFor(ask, "Ask")).not.toContain("height:480px");
  expect(ruleFor(ask, "Choices")).toContain("flex:0 1 auto;min-height:0");
});

it("lets a row go on in a new line with larger letters, and a height be only the least", () => {
  const tree = drawing({
    Home: screen({
      Bar: row.high(64)({ Rank: text("1").wide(40), Name: text("Ada").rest, Go: button("Go") }),
      Side: column.wide(280).over("Home").at("left")({ Menu: text("Menu") }),
    }),
  });
  const ruleIn = (by: number, name: string): string =>
    ruleFor(prepare(tree, "Home", larger(bones, by)), name);
  expect(ruleIn(1, "Bar")).toContain("flex:none;height:64px;");
  expect(ruleIn(1, "Bar")).not.toContain("wrap");
  expect(ruleIn(2, "Bar")).toContain("flex:none;min-height:128px;");
  expect(ruleIn(2, "Bar")).toContain("flex-direction:row;flex-wrap:wrap;");
  expect(ruleIn(1, "Name")).toContain("min-width:0");
  expect(ruleIn(2, "Name")).toContain("min-width:min(100%,192px)");
  // Neither is wider than all of the row.
  for (const name of ["Rank", "Go"]) {
    expect(ruleIn(1, name), name).toContain("flex:none;");
    expect(ruleIn(2, name), name).toContain("flex:none;max-width:100%;");
  }
  expect(ruleIn(2, "Side")).toContain("width:560px;max-width:min(100%,max(280px,100% - 56px))");
});

it("emits CSS Grid for uniform W wide, rest cards and lists, contents for flat tag lists, and flex-start for mixed rows", () => {
  const tree = drawing({
    Home: screen({
      Mixed: row.wraps({
        All: button("All"),
        Tag: button.many,
        Search: field("Find").wide(180).rest,
      }),
      Cards: row.wraps({
        One: column.wide(300).rest({ A: text("One") }),
        Two: column.wide(300).rest({ B: text("Two") }),
      }),
      Buttons: row.wraps({
        First: button("First").wide(240).rest,
        Second: button("Second").wide(240).rest,
      }),
      Titles: row.wraps({
        Heading: title.wide(240).rest.many,
      }),
      InRow: row({
        InnerDeck: row.wraps({
          C: column.wide(150).rest({ T: text("One") }),
          D: column.wide(150).rest({ U: text("Two") }),
        }),
        Side: button("Save"),
      }),
      AtLeft: row.wraps.at("left")({
        LeftA: column.wide(150).rest({ LA: text("One") }),
        LeftB: column.wide(150).rest({ LB: text("Two") }),
      }),
      SizedLeft: row.wraps.wide(400).at("left")({
        SizedA: column.wide(150).rest({ SA: text("One") }),
        SizedB: column.wide(150).rest({ SB: text("Two") }),
      }),
      Long: row.wraps.rest.scrolls({
        Card: column
          .wide(300)
          .rest.high(220)
          .many({ Title: title("Soup") }),
      }),
    }),
  });
  const normal = prepare(tree, "Home", bones);
  const big = prepare(tree, "Home", larger(bones, 2));
  const sheet = sizes(normal);
  const idOf = (name: string): number =>
    normal.cells.find(({ box: { name: own } }) => own === name)?.id ?? -1;

  expect(ruleFor(normal, "Mixed")).toContain(
    "display:flex;flex-direction:row;flex-wrap:wrap;align-content:flex-start;",
  );
  expect(sheet).toContain(`.b${idOf("Tag")}:not(:empty),.b${idOf("Tag")}>.r{display:contents}`);
  expect(sheet).toContain(`.b${idOf("Tag")}:empty{display:none}`);
  expect(ruleFor(normal, "Search")).toContain(
    `min-width:min(100%,var(--qd-w${idOf("Search")},180px))`,
  );

  expect(ruleFor(normal, "Cards")).toContain(
    `display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--qd-w${idOf("One")},300px)),1fr));grid-auto-rows:max-content;align-content:start;`,
  );
  expect(ruleFor(normal, "One")).toContain("width:100%;min-width:0;");
  // Intrinsically-sized wrapping rows stay on Flexbox so natural width matches the engine; explicit-width ones use CSS Grid.
  expect(ruleFor(normal, "InnerDeck")).toContain(
    "display:flex;flex-direction:row;flex-wrap:wrap;align-content:flex-start;",
  );
  expect(ruleFor(normal, "AtLeft")).toContain(
    "display:flex;flex-direction:row;flex-wrap:wrap;align-content:flex-start;",
  );
  expect(ruleFor(normal, "SizedLeft")).toContain(
    "display:grid;grid-template-columns:repeat(auto-fit,",
  );

  expect(sheet).toContain(`.b${idOf("Long")}>.v{`);
  expect(sheet).toContain("overflow:hidden auto;");
  expect(sheet).toContain("scrollbar-gutter:stable");
  expect(sheet).toContain(
    `.b${idOf("Card")}:not(:empty),.b${idOf("Card")}[data-cols]{flex:1000000 1 0%;`,
  );
  expect(sheet).toContain(`.b${idOf("Card")}:empty:not([data-cols]){display:none}`);
  expect(sheet).toContain(`.b${idOf("Card")}[data-cols]{display:block;position:relative}`);
  expect(sheet).toContain(`.b${idOf("Card")}[data-cols]>.r{position:absolute;display:grid;`);

  const ahead = inLetters(normal, big);
  const headingTeller = normal.cells.find(({ box: { name } }) => name === "Heading")?.rows
    ?.cells[0];
  // Container 1em is USUAL (16px), so 240px = 15em for both button (15px words) and title (18px words) grids.
  expect(ahead).toContain(
    `.b${idOf("Buttons")}{--qd-w${idOf("First")}:max(240px,round(15em,1px))}`,
  );
  expect(ahead).toContain(
    `.b${idOf("Heading")}{--qd-w${headingTeller?.id}:max(240px,round(15em,1px))}`,
  );
  expect(ahead).toContain(`--qd-w${idOf("Search")}:max(180px,`);
});

it("keeps lifted many overlays positioned on row.wraps boxes and scales ahead-of-time min-width on intrinsic wrapping lists", () => {
  const tree = drawing({
    Home: screen.row.wraps({
      All: button("All"),
      Tag: button.many,
      Toast: row.many.over("Home").at("bottom")({ Note: text("Saved") }),
      Cards: row.wraps({
        One: column.wide(200).rest({ A: text("One") }),
        Two: column.wide(200).rest({ B: text("Two") }),
        CardToast: row.many.over("Cards").at("bottom")({ CardNote: text("Done") }),
      }),
      AtLeft: row.wraps.at("left")({
        LeftTitle: title("Boat").wide(240).rest.many,
        LeftAct: button("Launch").wide(200).rest.many,
        LeftBox: column.wide(240).rest.many({ T: text("One") }),
      }),
      InRow: row({
        InnerDeck: row.wraps({
          InnerAct: button("Go").wide(200).rest.many,
        }),
        Side: button("Save"),
      }),
      Titles: row.wraps({
        Heading: title.wide(240).rest.many,
      }),
    }),
  });
  const normal = prepare(tree, "Home", bones);
  const big = prepare(tree, "Home", larger(bones, 2));
  const sheet = sizes(normal);
  const ahead = inLetters(normal, big);
  const cellOf = (name: string) => normal.cells.find(({ box: { name: own } }) => own === name);
  const idOf = (name: string): number => cellOf(name)?.id ?? -1;
  const tellerOf = (name: string): number => cellOf(name)?.rows?.cells[0]?.id ?? -1;

  // In-flow Tag flattens, while lifted many overlays on both Flex and Grid row.wraps keep their overlay rules.
  expect(sheet).toContain(`.b${idOf("Tag")}:not(:empty),.b${idOf("Tag")}>.r{display:contents}`);
  for (const name of ["Toast", "CardToast"]) {
    const id = idOf(name);
    expect(sheet, name).not.toContain(`.b${id}:not(:empty),.b${id}>.r{display:contents}`);
    expect(ruleFor(normal, name), name).toContain(
      "align-self:stretch;max-height:100%;flex:none;margin-top:auto",
    );
    expect(ruleFor(normal, name), name).toContain(
      "isolation:isolate;display:flex;flex-direction:row",
    );
  }

  // Intrinsic-width row.wraps stays on Flexbox and reads --qd-w<teller> on the list element.
  expect(ruleFor(normal, "AtLeft")).toContain(
    "display:flex;flex-direction:row;flex-wrap:wrap;align-content:flex-start;",
  );
  expect(sheet).toContain(
    `.b${idOf("LeftTitle")}:not(:empty){flex:1000000 1 0%;min-width:min(100%,var(--qd-w${tellerOf("LeftTitle")},240px))`,
  );
  expect(sheet).toContain(
    `.b${idOf("LeftAct")}:not(:empty){flex:1000000 1 0%;min-width:min(100%,var(--qd-w${tellerOf("LeftAct")},200px))`,
  );
  expect(sheet).toContain(
    `.b${idOf("InnerAct")}:not(:empty){flex:1000000 1 0%;min-width:min(100%,var(--qd-w${tellerOf("InnerAct")},200px))`,
  );

  // List element defines --qd-w<teller> in container USUAL (16px) ems; teller uses its own word size ems (18px / 15px).
  expect(ahead).toContain(
    `.b${idOf("LeftTitle")}{--qd-w${tellerOf("LeftTitle")}:max(240px,round(15em,1px))}`,
  );
  expect(ahead).toContain(
    `.b${tellerOf("LeftTitle")}{--qd-w${tellerOf("LeftTitle")}:max(240px,round(13.33334em,1px))}`,
  );
  expect(ahead).toContain(
    `.b${idOf("LeftAct")}{--qd-w${tellerOf("LeftAct")}:max(200px,round(12.5em,1px))}`,
  );
  expect(ahead).toContain(
    `.b${tellerOf("LeftAct")}{--qd-w${tellerOf("LeftAct")}:max(200px,round(13.33334em,1px))}`,
  );
  expect(ahead).toContain(
    `.b${idOf("InnerAct")}{--qd-w${tellerOf("InnerAct")}:max(200px,round(12.5em,1px))}`,
  );
  // Container list does not widen with letters, so it emits no --qd-w.
  expect(ahead).not.toContain(`--qd-w${tellerOf("LeftBox")}`);
  // Grid list emits --qd-w once via gridTrackIn without duplicating its selector.
  const headingId = idOf("Heading");
  expect(ahead).toContain(
    `.b${headingId}{--qd-w${tellerOf("Heading")}:max(240px,round(15em,1px))}`,
  );
  expect(ahead).not.toContain(`.b${headingId},.b${headingId}`);
});

it("emits line-clamp rules on .in, row shrinking with min-width:0, and print-hidden .qd-tip", () => {
  const tree = drawing({
    Home: screen({
      Bar: row({
        Menu: button.row({
          Label: text("Chats and more").lines(1),
          Icon: text("⌄"),
        }),
        Title: title("Weekend trip to the lighthouse").lines(1),
        Side: button("Settings"),
      }),
      Notes: text("Milk, eggs, bread, coffee").linesUpTo(3),
      Split: row({
        Left: button("First shared button").rest.lines(1),
        Right: button("Second shared button").rest.linesUpTo(2),
      }),
    }),
  });
  const one = prepare(tree, "Home", bones);
  const sheet = sizes(one);
  const idOf = (name: string): number =>
    one.cells.find(({ box: { name: own } }) => own === name)?.id ?? -1;

  // Non-shared clamped box puts display:flex + align-items:center + padding on outer and line-clamp on .in.
  expect(ruleFor(one, "Title")).toContain("flex:0 1 auto;min-width:0;");
  expect(ruleFor(one, "Title")).toContain("display:flex;align-items:center;");
  expect(sheet).toContain(
    `.b${idOf("Title")}>.in{flex:1 1 auto;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;white-space:pre;text-overflow:ellipsis}`,
  );
  expect(sheet).toContain(
    `.b${idOf("Notes")}>.in{flex:1 1 auto;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}`,
  );
  // Container holding clamped text shrinks; unclamped icon and sibling keep width:max-content.
  expect(ruleFor(one, "Menu")).toContain("flex:0 1 auto;min-width:0");
  expect(ruleFor(one, "Icon")).toContain("flex:none;width:max-content");
  expect(ruleFor(one, "Side")).toContain("flex:none;width:max-content");
  // Shared clamped boxes keep padding off the outer box and use margin on .in so vertical overflow never leaks.
  expect(ruleFor(one, "Left")).not.toContain("padding");
  expect(sheet).toMatch(new RegExp(`\\.b${idOf("Left")}>\\.in\\{flex:1 1 0%;min-width:0;margin:`));
  // Tooltip base rule and print suppression are present; hands(one) keeps color-only invariant.
  expect(sheet).toContain(".qd-tip{position:absolute;z-index:4;");
  expect(sheet).toContain(".qd-tip{display:none!important}");
  expect(hands(one)).toContain(".qd-tip{background:");
  expect(properties(hands(one) + colors(one)).filter((name) => !COLORS.test(name))).toEqual([]);
});
