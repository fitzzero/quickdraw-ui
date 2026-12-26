// What the bar and the keys do. All of it is about what is selected.
import { type Rect, spanOf } from "#board/rect";
import { lookAt, pageFrom } from "#board/view";
import { entryAt } from "#bones/address";
import type { Item } from "#web/board/bar";
import { addPage } from "#web/board/draw-page";
import { type Field, SENTENCE } from "#web/board/field";
import { rectOn } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** Another page: as large as the last one, or as fits the window, and where there is room for it. */
function newPage(surface: Surface): void {
  const { pane, view, sheets } = surface;
  const last = sheets.all.at(-1);
  const isTall = pane.wide < 700;
  const { wide, high } = last ? sizeOf(last.box) : pageFrom([0, 0], isTall ? [1, 2] : [2, 1]);
  const rect = { x: view.x - wide / 2, y: view.y - high / 2, wide, high };
  addPage(surface, surface.freePlace(rect));
}
const sizeOf = ({ wide = 390, high = 844 }: { wide?: number; high?: number }) => ({ wide, high });

/** All that lies on the board. */
function wholeOf({ sheets, copy }: Surface): Rect | undefined {
  const pages = sheets.all.map((sheet) => {
    const { x, y, wide, high } = rectOn(sheet);
    return { x, y: y - 30, wide, high: high + 30 };
  });
  const said = [...copy.notes.values()].flatMap(({ at, says }) =>
    at
      ? [{ x: at[0], y: at[1], wide: says.length * SENTENCE.size * 0.55, high: SENTENCE.line }]
      : [],
  );
  return pages.length + said.length > 0 ? spanOf([...pages, ...said]) : undefined;
}
/** Everything in sight, or one page or box of it. */
export function look(surface: Surface, at: string, isAtOnce = false): void {
  const sheet = surface.sheetNamed(at.split(".")[0]);
  const rect = at === "all" ? wholeOf(surface) : sheet && rectOn(sheet);
  if (!rect) {
    return;
  }
  const view = lookAt(surface.pane, rect);
  if (isAtOnce) {
    surface.view = view;
    surface.ears.wake();
  } else {
    surface.goTo(view);
  }
}
export function remove(surface: Surface): void {
  const { picked } = surface;
  if (picked !== undefined) {
    surface.make([{ do: "remove", box: picked }]);
  }
}

export function itemsOf(surface: Surface, field: Field): readonly (readonly Item[])[] {
  const { picked, choice, copy, sheets } = surface;
  const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
  const last: readonly Item[] = [
    { icon: "undo", says: "Undo", onPress: () => surface.undo() },
    { icon: "redo", says: "Redo", onPress: () => surface.undo(true) },
  ];
  const isEmpty = sheets.all.length === 0;
  const all: Item = {
    icon: "all",
    says: "Whole board",
    onPress: () => look(surface, "all"),
    isOff: isEmpty,
  };
  if (!box || picked === undefined) {
    const page: Item = { icon: "page", says: "New page", onPress: () => newPage(surface) };
    return [[page], last, [all]];
  }
  const isInPage = picked.includes(".");
  return [
    [{ icon: "name", says: box.name, isName: true, onPress: () => field.write(picked) }],
    [
      ...(choice && choice.landings.length > 1
        ? [{ icon: "next", says: "Somewhere else", onPress: () => surface.elsewhere() } as const]
        : []),
      ...(isInPage
        ? [
            {
              icon: "top",
              says: "On top",
              isOn: box.over !== undefined,
              onPress: () => surface.onTop(),
            } as const,
          ]
        : []),
      { icon: "gone", says: "Delete", onPress: () => remove(surface) },
    ],
    last,
  ];
}
