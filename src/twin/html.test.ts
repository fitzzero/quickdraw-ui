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

  const desk = write(
    fill(App, "Desk", { Home: "/", Scores: "/scores", Help: "/help", Page: "bar", Dialog: null }),
    bones,
  ).body;
  expect(desk.match(/<(main|header|footer|nav)\b/g)).toEqual([
    "<nav",
    "<header",
    "<main",
    "<footer",
  ]);
  expect(desk).toContain('<header class="b9" data-edge="Header">');
  expect(desk).toContain('<footer class="b20" data-edge="Footer">');

  const hiddenBar = write(
    fill(App, "Desk", { Home: "/", Scores: "/scores", Help: "/help", Page: null, Dialog: null }),
    bones,
  ).body;
  expect(hiddenBar).toContain('<header class="b9" data-edge="Header" hidden>');

  const insideNav = write(
    fill(App, "InsideNav", { Footer: nothing, Nav: "/", Tab: "/tab" }),
    bones,
  ).body;
  expect(insideNav.match(/<(main|header|footer|nav)\b/g)).toEqual([
    "<main",
    "<nav",
    "<header",
    "<footer",
  ]);

  // Without a box called Main, the whole screen is <main>, so Header and Footer inside it stay plain divs.
  const noMain = write(fill(App, "NoMain", { Go: "/" }), bones).body;
  expect(noMain.startsWith('<main class="b0">')).toBe(true);
  expect(noMain.match(/<(main|header|footer|nav)\b/g)).toEqual(["<main", "<nav"]);
});
