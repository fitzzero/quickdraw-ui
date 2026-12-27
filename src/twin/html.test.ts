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
  row,
  same,
  screen,
  text,
  title,
  toggle,
} from "#draw/index";
import { newPart, take } from "#engine/given";
import { prepare } from "#engine/page";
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
  expect(write(filled(true), bones).body).toBe(
    '<main class="b0">' +
      '<button class="b1" type="button">Copied</button>' +
      '<a class="b2" href="/">Home</a>' +
      '<button class="b3" type="button" role="switch" aria-checked="true">Muted</button>' +
      '<input class="b4" size="1" autocomplete="off" placeholder="Write here" aria-label="Write here">' +
      "</main>",
  );
  expect(write(filled(false), bones).body).toBe(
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
  const { body } = write(
    fill(Notes, "Notes", {
      Six: typed("\n\nA <b>\r\nand\ra C"),
      Say: { ...typed("Hi"), onEnter: nothing },
      ...{ One: typed("On\ne"), Two: typed("") },
    }),
    bones,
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

  const deskReady = write(
    fill(App, "Desk", { Home: "/", Page: "ready", Dialog: null }),
    bones,
  ).body;
  expect(deskReady.startsWith('<div class="b0">')).toBe(true);
  expect(deskReady.match(/<main\b/g)).toEqual(["<main"]);
  expect(deskReady).toContain(
    '<main class="b6" data-edge="Main"><h1 class="b7">High scores</h1></main>',
  );

  const deskAway = write(fill(App, "Desk", { Home: "/", Page: null, Dialog: null }), bones).body;
  expect(deskAway.startsWith('<div class="b0">')).toBe(true);
  expect(deskAway).toContain('<main class="b6" data-edge="Main" hidden>');

  const phone = write(fill(App, "Phone", { Menu: nothing, is: "ready" }), bones).body;
  expect(phone.startsWith('<div class="b0">')).toBe(true);
  expect(phone.match(/<main\b/g)).toEqual(["<main"]);
  expect(phone).toContain(
    '<main class="b3" data-edge="Main"><h1 class="b4">High scores</h1></main>',
  );

  const modalOnly = write(fill(App, "ModalOnly", { Main: nothing, Dialog: null }), bones).body;
  expect(modalOnly.startsWith('<main class="b0">')).toBe(true);
  expect(modalOnly.match(/<main\b/g)).toEqual(["<main"]);
});
