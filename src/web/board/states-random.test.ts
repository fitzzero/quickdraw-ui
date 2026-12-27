// Random hands on a board with states and lists, as fast as they can. They find what nobody thinks of: whatever somebody
// does, one sees what the text says for the states that they look at.
import { expect, it, vi } from "vitest";
import { canHold } from "#board/home";
import { land } from "#board/land";
import { type Laid, layPage, numberOf, pathOf, rectOf } from "#board/lay";
import { Dice } from "#board/robot";
import { entries } from "#bones/tree";
import { MOUSE } from "#web/board/aim";
import { surfaceWith } from "#web/board/fixture";
import { lift } from "#web/board/take";
import { addState } from "#web/board/state-items";
import type { Surface } from "#web/board/surface";

vi.setConfig({ testTimeout: 60_000 });

const DRAWN = `Chats: screen, 390 x 844
  Head: row, 60 high
    Title: title "Chats", rest
    New: button
  List: rest, scrolls
    Row: row, 60 high, only in filled, many
      Who: text "Ada"
    Gray: 60 high, only in loading, many
    Hint: text "No chats yet.", only in empty
  Me: 60 high, only in signed in
  Menu: 200 high, over Chats, top, only in signed in
    Leave: link

Phone: screen, 390 x 844
  List: same as Chats.List, rest
  Foot: 80 high
`;
const NAMES = ["empty", "filled", "Not sent", "loading"];
/** One step of a hand, of the bar, or of a key. */
function step(surface: Surface, dice: Dice): string {
  const { copy } = surface;
  const all = entries(copy.shown);
  const { path = "", box = { name: "" } } = dice.pick(all) ?? {};
  const says = dice.pick([
    ...(["choose", "choose", "choose", "new state", "always", "many", "draw", "draw"] as const),
    ...(["pick", "pick", "carry", "carry", "delete", "rename", "undo", "undo", "redo"] as const),
  ]);
  const steps: Record<typeof says, () => void> = {
    choose: () => {
      const states = (box.inside ?? []).flatMap(({ onlyIn }) => onlyIn ?? []);
      surface.choose(path, dice.pick([...states, ...states, undefined]));
    },
    "new state": () => {
      if (canHold({ box, holds: box.inside !== undefined })) {
        surface.pick(path);
        addState(surface, path, dice.pick(NAMES));
      }
    },
    always: () => surface.make([{ do: "set", box: path, facts: {}, not: ["onlyIn"] }]),
    many: () => surface.make([{ do: "set", box: path, facts: { many: true } }]),
    draw: () => {
      const [sheet, at] = [dice.pick(surface.sheets.all), [dice.from(0, 300), dice.from(0, 700)]];
      if (sheet) {
        const [x = 0, y = 0] = at;
        const to = [x + dice.from(30, 200), y + dice.from(20, 200)] as const;
        const [first] = land(sheet.laid, { from: [x, y], to, slack: 9 });
        if (first && surface.make(first.changes)) {
          surface.pick(first.box);
        }
      }
    },
    pick: () => surface.pick(dice.next() < 0.3 ? undefined : path),
    carry: () => {
      const sheet = surface.sheetNamed(path.split(".")[0]);
      if (sheet && path.includes(".") && surface.has(path)) {
        const act = lift(surface, { sheet, path, isThing: true }, [100, 100], MOUSE);
        surface.act = act;
        act.move([dice.from(0, 900), dice.from(0, 800)]);
        surface.act = undefined;
        act.end();
      }
    },
    delete: () => surface.make([{ do: "remove", box: path }]),
    rename: () => surface.make([{ do: "rename", box: path, name: `Box ${dice.below(90)}` }]),
    undo: () => surface.undo(),
    redo: () => surface.undo(true),
  };
  steps[says]();
  return `${says} ${path}`;
}
/** Each box on this page that one sees, and where. */
const picture = ({ page, part }: Laid): readonly string[] =>
  page.cells
    .filter(({ at }) => part.isThere[at])
    .map(({ at }) => `${pathOf(page, at)} ${JSON.stringify(rectOf(part, at))}`);

it("one sees what the text says for the chosen states, and always what is selected", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const [surface, dice] = [surfaceWith(DRAWN), new Dice(seed)];
    const done: string[] = [];
    for (let k = 0; k < 40; k++) {
      done.push(step(surface, dice));
      const { copy, looks, states, picked, sheets } = surface;
      const why = `seed ${seed}: ${done.join(", ")}`;
      for (const { name, laid } of sheets.all) {
        expect(picture(laid), why).toEqual(picture(layPage(copy.shown, name, looks)));
      }
      if (picked !== undefined) {
        const { page, part } = surface.sheetNamed(picked.split(".")[0])?.laid ?? {};
        expect(page && part?.isThere[numberOf(page, picked)], why).toBe(true);
      }
      expect(
        [...states.keys()].filter((path) => !surface.has(path)),
        why,
      ).toEqual([]);
    }
  }
});
