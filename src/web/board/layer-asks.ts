// What the editor asks for: a change of the selected box, or another of its states. While somebody only thinks about it, the
// board shows what it would be like.
import { changesForAll } from "#board/about-all";
import { changesFor } from "#board/adjust";
import { numberOf, statesAt } from "#board/lay";
import { turnsTo } from "#board/states";
import { rectOnPane } from "#board/view";
import type { Ask } from "#web/board/layer-lines";
import { changed, Preview, turned } from "#web/board/preview";
import { onesOf } from "#web/board/several-items";
import { rectOn, type Sheet } from "#web/board/sheets";
import type { Surface } from "#web/board/surface";

/** The selected box, and the page that it's on. */
function boxOf(surface: Surface): readonly [path: string, sheet: Sheet] | undefined {
  const { picked = "" } = surface;
  const sheet = surface.sheetNamed(picked.split(".")[0]);
  return sheet && [picked, sheet];
}
/** What somebody only looked at is gone once it's about something else, or once somebody has drawn on that page. */
export function lookAgain(surface: Surface): void {
  const { plan, ears } = surface;
  if (plan instanceof Preview && !plan.isStill(surface)) {
    surface.plan = undefined;
    ears.wake();
  }
}
/** The board shows what it would be like. */
export function look(surface: Surface, ask: Ask | undefined): void {
  surface.plan = undefined;
  surface.plan = ask && (surface.several.length > 0 ? lookAll : lookOne)(surface, ask);
  surface.ears.wake();
}
function lookOne(surface: Surface, ask: Ask): Preview | undefined {
  const [path, sheet] = boxOf(surface) ?? [];
  if (!sheet || path === undefined) {
    return undefined;
  }
  if (ask.do === "look") {
    return new Preview([turned(sheet, path, stateFor(sheet, path, ask.at))], surface, [sheet]);
  }
  const changes = changesFor(sheet.laid, path, ask);
  return changes.length > 0
    ? new Preview(changed([sheet], changes, path), surface, [sheet])
    : undefined;
}
/** Only pages that one sees have to show it. */
function lookAll(surface: Surface, ask: Ask): Preview | undefined {
  const all = onesOf(surface);
  const changes = ask.do === "look" ? [] : changesForAll(all, ask);
  const pages = new Set(all.map(({ path }) => path.split(".")[0]));
  const { sheets, view, pane } = surface;
  const seen = sheets.all.filter((sheet) => {
    const { x, y, wide, high } = rectOnPane(view, pane, rectOn(sheet));
    return pages.has(sheet.name) && x < pane.wide && y < pane.high && x + wide > 0 && y + high > 0;
  });
  return changes.length > 0 ? new Preview(changed(seen, changes), surface, seen) : undefined;
}
export function set(surface: Surface, ask: Ask): void {
  const [path, sheet] = boxOf(surface) ?? [];
  const all = onesOf(surface);
  surface.plan = undefined;
  if (ask.do === "look") {
    if (sheet && path !== undefined) {
      surface.choose(path, stateFor(sheet, path, ask.at));
    }
  } else {
    const one = sheet && path !== undefined ? changesFor(sheet.laid, path, ask) : [];
    const changes = all.length > 0 ? changesForAll(all, ask) : one;
    if (changes.length > 0 && surface.make(changes)) {
      // What lies on top of a page now, or doesn't any more, stays in sight.
      surface.take(surface.names);
    }
  }
  surface.ears.wake();
}
/** A press on the state that one sees already shows what is always there. */
function stateFor({ laid }: Sheet, path: string, state: string): string | undefined {
  const given = statesAt(laid.part, numberOf(laid.page, path));
  return given ? turnsTo(given, state) : state;
}
