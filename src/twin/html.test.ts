import { expect, it } from "vitest";
import { button, drawing, field, fill, type Filled, link, screen, toggle } from "#draw/index";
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
