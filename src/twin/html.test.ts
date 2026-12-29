import { expect, it } from "vitest";
import {
  box,
  button,
  column,
  drawing,
  field,
  fill,
  type Filled,
  link,
  picture,
  row,
  same,
  screen,
  text,
  title,
  toggle,
} from "#draw/index";
import { chart } from "#chart/chart";
import { newPart, take } from "#engine/given";
import { type Cell, prepare } from "#engine/page";
import { bones } from "#skin/bones";
import { type Attributes, saidOf } from "#twin/html";
import { write } from "#twin/write";

const Controls = drawing({
  Controls: screen({
    Copy: button,
    Path: link,
    Mute: toggle,
    Draft: field,
  }),
});

const nothing = (): void => undefined;
/** The page as text. Who has made it is a matter of its own: see made.test.ts. */
const bodyOf = (page: Filled): string =>
  write(page, bones).body.replace(/^(<\w+) data-made="[^"]+"/, "$1");
const filled = (isNamed: boolean): Filled =>
  fill(Controls, "Controls", {
    Copy: { onPress: nothing, says: isNamed ? "Copied" : "" },
    Path: { to: "/", says: isNamed ? "Home" : "" },
    Mute: { on: true, onToggle: nothing, says: isNamed ? "Muted" : "" },
    Draft: { value: "", onType: nothing, says: isNamed ? "Write here" : "" },
  });

/** Updates an element's attributes in place, as `Twin.setAll` does. */
function applyAll(target: Map<string, string>, attributes: Attributes): void {
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined) {
      target.delete(name);
    } else {
      target.set(name, value);
    }
  }
}

it("drops the old aria-label when words come from code, and brings it back without them", () => {
  const page = prepare(Controls, "Controls", bones);
  const part = newPart(page);
  const byName = new Map(page.cells.map((cell) => [cell.box.name, cell]));
  const kept = new Map(page.cells.map((cell) => [cell.box.name, new Map<string, string>()]));
  const turn = (isNamed: boolean): Record<string, string | undefined> => {
    take(part, filled(isNamed).values);
    for (const name of ["Copy", "Path", "Mute", "Draft"]) {
      const cell = byName.get(name);
      const map = kept.get(name);
      if (cell && map) {
        applyAll(map, saidOf(part, cell));
      }
    }
    return Object.fromEntries(
      ["Copy", "Path", "Mute", "Draft"].map((name) => [name, kept.get(name)?.get("aria-label")]),
    );
  };

  expect(turn(false)).toEqual({
    Copy: "Copy",
    Path: "Path",
    Mute: "Mute",
    Draft: "Draft",
  });
  expect(turn(true)).toEqual({
    Copy: undefined,
    Path: undefined,
    Mute: undefined,
    Draft: "Write here",
  });
  expect(turn(false)).toEqual({
    Copy: "Copy",
    Path: "Path",
    Mute: "Mute",
    Draft: "Draft",
  });

  // The page as text stays the same to the letter: `undefined` writes nothing.
  expect(bodyOf(filled(true))).toBe(
    '<main class="b0">' +
      '<button class="b1" type="button">Copied</button>' +
      '<a class="b2" href="/">Home</a>' +
      '<button class="b3" type="button" role="switch" aria-checked="true">Muted</button>' +
      '<input class="b4" size="1" autocomplete="off" placeholder="Write here" aria-label="Write here">' +
      "</main>",
  );
  expect(bodyOf(filled(false))).toBe(
    '<main class="b0">' +
      '<button class="b1" type="button" aria-label="Copy"></button>' +
      '<a class="b2" href="/" aria-label="Path"></a>' +
      '<button class="b3" type="button" role="switch" aria-checked="true" aria-label="Mute"></button>' +
      '<input class="b4" size="1" autocomplete="off" placeholder="Draft" aria-label="Draft">' +
      "</main>",
  );
});

it("writes a field for many lines with its lines, and all that others say about themselves", () => {
  const Notes = drawing({
    Notes: screen({
      Six: field("Six\n lines").lines(6),
      Say: field("Say\n  something").linesUpTo(5),
      High: field("High").high(200).disabled,
      Bar: row({ One: field("One").rest, Two: field("Two").rest.lines(2) }),
    }),
  });
  const typed = (value: string) => ({ value, onType: nothing });
  const body = bodyOf(
    fill(Notes, "Notes", {
      Six: typed("\n\nA <b>\r\nand\ra C"),
      Say: { ...typed("Hi"), onEnter: nothing },
      ...{ One: typed("On\ne"), Two: typed("") },
    }),
  );
  expect(body).toBe(
    '<main class="b0">' +
      // A browser leaves out the first of these ends.
      '<div class="b1"><textarea class="in" rows="1" placeholder="Six\n lines" aria-label="Six\n lines">\n\n\nA &lt;b&gt;\nand\na C</textarea></div>' +
      '<div class="b2"><textarea class="in" rows="1" placeholder="Say something" aria-label="Say\n  something" enterkeyhint="go">Hi</textarea></div>' +
      '<div class="b3"><textarea class="in" rows="1" placeholder="High" aria-label="High" disabled></textarea></div>' +
      '<div class="b4" data-edge="Bar">' +
      '<div class="b5"><input class="in" size="1" autocomplete="off" placeholder="One" aria-label="One" value="One"></div>' +
      '<div class="b6"><textarea class="in" rows="1" placeholder="Two" aria-label="Two"></textarea></div>' +
      "</div></main>",
  );
});

it("lets a field keep the focus while code has turned it off", () => {
  const Talk = drawing({
    Talk: screen({
      Name: field("Your name"),
      Say: field("Say something").linesUpTo(5),
      Bar: row({ Find: field("Find").rest, Hint: text("Hi").rest }),
      Dead: field("Dead").disabled,
    }),
  });
  const talk = (onType: (() => void) | null): Filled => {
    const typed = (value: string) => ({ value, onType, onEnter: nothing });
    return fill(Talk, "Talk", {
      ...{ Name: typed("Ada"), Say: typed("Hi\nBen"), Find: typed(""), Dead: typed("") },
    });
  };
  const saysOff = 'enterkeyhint="go" readonly aria-disabled="true"';
  expect(bodyOf(talk(null))).toBe(
    '<main class="b0">' +
      `<input class="b1" size="1" autocomplete="off" value="Ada" placeholder="Your name" aria-label="Your name" ${saysOff}>` +
      `<div class="b2"><textarea class="in" rows="1" placeholder="Say something" aria-label="Say something" ${saysOff}>Hi\nBen</textarea></div>` +
      `<div class="b3" data-edge="Bar"><div class="b4"><input class="in" size="1" autocomplete="off" placeholder="Find" aria-label="Find" ${saysOff}></div><p class="b5"><span class="in">Hi</span></p></div>` +
      // Whatever the drawing says about it, code speaks of it now. So somebody can be in this one, too.
      `<input class="b6" size="1" autocomplete="off" placeholder="Dead" aria-label="Dead" ${saysOff}>` +
      "</main>",
  );
  expect(bodyOf(talk(nothing))).not.toMatch(/readonly|disabled/);
  // An open page hears of all three each time, so none of them stays behind.
  const page = prepare(Talk, "Talk", bones);
  const part = newPart(page);
  const about = ({ values }: Filled): object => {
    take(part, values);
    const { disabled, readonly, "aria-disabled": aria } = saidOf(part, page.cells[1] as Cell);
    return { disabled, readonly, aria };
  };
  expect(about(talk(null))).toEqual({ disabled: undefined, readonly: "", aria: "true" });
  expect(about(talk(nothing))).toEqual({
    ...{ disabled: undefined, readonly: undefined, aria: undefined },
  });
});

it("gives <main> to the first box called Main outside of what lies on top, and borrowed ones too", () => {
  const App = drawing({
    Desk: screen.row({
      Sidebar: column.wide(240)({ Home: link("Home") }),
      Page: column.rest({
        Bar: row.high(56)({ Where: text("Scores") }),
        Main: column.rest.onlyIn("ready")({ Heading: title("High scores") }),
        Other: column({ Main: box }),
      }),
      Dialog: column.over("Desk").at("middle")({
        Main: column({ Inside: text("Hi") }),
        Close: button("Close"),
      }),
    }),
    Phone: screen({
      Bar: row.high(56)({ Menu: button("Menu") }),
      Main: same("Desk.Page.Main"),
    }),
    ModalOnly: screen({
      Main: button("Main"),
      Dialog: column.over("ModalOnly").at("middle")({
        Main: column({ Inside: text("Hi") }),
        Close: button("Close"),
      }),
    }),
  });

  const deskReady = bodyOf(fill(App, "Desk", { Home: "/", Page: "ready", Dialog: null }));
  expect(deskReady.startsWith('<div class="b0">')).toBe(true);
  expect(deskReady.match(/<main\b/g)).toEqual(["<main"]);
  expect(deskReady).toContain(
    '<main class="b6" data-edge="Main"><h1 class="b7">High scores</h1></main>',
  );

  const deskAway = bodyOf(fill(App, "Desk", { Home: "/", Page: null, Dialog: null }));
  expect(deskAway.startsWith('<div class="b0">')).toBe(true);
  expect(deskAway).toContain('<main class="b6" data-edge="Main" hidden>');

  const phone = bodyOf(fill(App, "Phone", { Menu: nothing, is: "ready" }));
  expect(phone.startsWith('<div class="b0">')).toBe(true);
  expect(phone.match(/<main\b/g)).toEqual(["<main"]);
  expect(phone).toContain(
    '<main class="b3" data-edge="Main"><h1 class="b4">High scores</h1></main>',
  );

  const modalOnly = bodyOf(fill(App, "ModalOnly", { Main: nothing, Dialog: null }));
  expect(modalOnly.startsWith('<main class="b0">')).toBe(true);
  expect(modalOnly.match(/<main\b/g)).toEqual(["<main"]);
});

it("gives <header>, <footer> and <nav> by the same rule, with Header and Footer only outside of Main", () => {
  const App = drawing({
    Desk: screen.row({
      Sidebar: column.wide(240)({
        Nav: column({ Home: link("Home"), Scores: link("Scores") }),
        OtherNav: column({ Nav: column({ Help: link("Help") }) }),
      }),
      Page: column.rest({
        Header: row.high(56).onlyIn("bar")({ Where: text("Scores") }),
        Second: column({ Header: row({ Extra: text("Ignored") }) }),
        Main: column.rest({
          Header: row({ Sub: text("Inside main") }),
          Footer: row({ Note: text("Also inside") }),
          Heading: title("High scores"),
        }),
        Footer: row.high(48)({ Legal: text("MIT") }),
      }),
      Dialog: column.over("Desk").at("middle")({
        Header: row({ Top: text("Modal") }),
        Nav: row({ Back: link("Back") }),
        Footer: row({ Close: button("Close") }),
      }),
    }),
    InsideNav: screen({
      Header: title("Not a plain box"),
      Footer: button("Footer"),
      Nav: link("Nav"),
      Main: column.rest({
        Header: row({ Inner: text("In main") }),
        Nav: row({ Tab: link("Overview") }),
      }),
      After: column({
        Header: row({ Real: text("Outside main") }),
        Footer: same("Desk.Page.Footer"),
      }),
    }),
    NoMain: screen({
      Header: row({ Top: text("Inside root main") }),
      Nav: row({ Go: link("Go") }),
      Footer: row({ End: text("Inside root main") }),
    }),
  });

  const desk = bodyOf(
    fill(App, "Desk", { Home: "/", Scores: "/scores", Help: "/help", Page: "bar", Dialog: null }),
  );
  expect(desk.match(/<(main|header|footer|nav)\b/g)).toEqual([
    "<nav",
    "<header",
    "<main",
    "<footer",
  ]);
  expect(desk).toContain('<header class="b9" data-edge="Header">');
  expect(desk).toContain('<footer class="b20" data-edge="Footer">');

  const hiddenBar = bodyOf(
    fill(App, "Desk", { Home: "/", Scores: "/scores", Help: "/help", Page: null, Dialog: null }),
  );
  expect(hiddenBar).toContain('<header class="b9" data-edge="Header" hidden>');

  const insideNav = bodyOf(fill(App, "InsideNav", { Footer: nothing, Nav: "/", Tab: "/tab" }));
  expect(insideNav.match(/<(main|header|footer|nav)\b/g)).toEqual([
    "<main",
    "<nav",
    "<header",
    "<footer",
  ]);

  // Without a box called Main, the whole screen is <main>, so Header and Footer inside it stay plain divs.
  const noMain = bodyOf(fill(App, "NoMain", { Go: "/" }));
  expect(noMain.startsWith('<main class="b0">')).toBe(true);
  expect(noMain.match(/<(main|header|footer|nav)\b/g)).toEqual(["<main", "<nav"]);
});

it("writes no name onto the edge of a part that is all of the page, because the page ends there", () => {
  const Parts = drawing({ Card: column({ Side: column({ Who: text("Ada") }) }) });
  const body = bodyOf(fill(Parts, "Card", {}));
  expect(body).toContain('data-edge="Side"');
  expect(body).not.toContain("Card");
});

it("lets somebody use a chart by keys, and writes it as a table for whoever can't see it", () => {
  const Charts = drawing({ Charts: screen({ Large: picture, Small: picture }) });
  const given = { says: "Power & light", most: 9, from: 0, step: 3600 };
  const lanes = [{ id: 1, name: "<Cranes>", of: [1, 2, 3] }];
  const { body: html } = write(
    fill(Charts, "Charts", {
      Large: chart({ ...given, lanes }),
      Small: chart({ ...given, lanes, isSmall: true }),
    }),
    bones,
  );
  const [, large = "", small = ""] = html.split(/(?=<div class="b[12])/);
  expect(large).toContain('role="group"');
  expect(large).toContain('tabindex="0"');
  expect(large).toContain('aria-label="Power &amp; light"');
  expect(large).toContain("<caption>Power &amp; light</caption>");
  expect(large).toContain('<th scope="row">&lt;Cranes&gt;</th>');
  // Nobody can do anything with a small one. It's a picture with a table.
  expect(small).toContain('role="img"');
  expect(small).not.toContain("tabindex");
  expect(small).toContain("<table>");
  // Nobody knows yet how large they're going to be. So they're drawn for what is usual, and stretch.
  expect(large).toContain('viewBox="0 0 820 440"');
  expect(small).toContain('viewBox="0 0 180 60"');
});
