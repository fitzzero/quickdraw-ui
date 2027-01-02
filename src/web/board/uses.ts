// The way from a box to the part that it shows, and from there to all pages that show it.
import { partsOn } from "#board/as-shown";
import { cellAt, numberOf } from "#board/lay";
import { entryAt, partAt } from "#bones/address";
import { asOf, entriesOf, isForPages } from "#bones/tree";
import { bringIntoSight, keepInSight } from "#web/board/sight";
import type { Surface } from "#web/board/surface";

/**
 * The part that a box repeats, by its address. The box can stand in a part itself, as one sees it on a page. And it can show
 * one that only shows another one. Then it's that one, because nobody can change anything in between.
 */
function partShownBy(surface: Surface, path = ""): string | undefined {
  const { shown } = surface.copy;
  const page = surface.sheetNamed(path.split(".")[0])?.laid.page;
  const at = page ? numberOf(page, path) : -1;
  const box = page && at >= 0 ? cellAt(page, at).box : entryAt(shown, path)?.box;
  return box?.same === undefined ? undefined : partAt(shown, path, box);
}
/** The part that the selected box repeats. */
export const partOfPicked = (surface: Surface): string | undefined =>
  partShownBy(surface, surface.picked);
/** In which states one always sees that part there. */
export const statesOfPart = ({ copy, picked = "" }: Surface): readonly string[] =>
  asOf(entryAt(copy.shown, picked)?.box ?? {});
/** Selects the part itself and shows it. There, one can change it. `box` is one that shows it, such as what is selected. */
export function goToPart(surface: Surface, box = surface.picked): void {
  const part = partShownBy(surface, box);
  if (part !== undefined) {
    bringIntoSight(surface, part, surface.pane.high);
  }
}

// --- from a part to the pages

/** The box on each page that shows this part, or in which one sees it. */
export function usesOf({ sheets, copy }: Surface, part: string): readonly string[] {
  const { shown } = copy;
  const box = part.includes(".") ? undefined : entryAt(shown, part)?.box;
  if (!box || !isForPages(box)) {
    return [];
  }
  const pages = sheets.all.filter((sheet) => !isForPages(sheet.box) && sheet.parts.includes(box));
  return pages.flatMap((sheet) => {
    const use = entriesOf(sheet.box).find(
      (one) => one.box.same !== undefined && partsOn(shown, one.box).includes(box),
    );
    return use ? [use.path] : [];
  });
}
/** Shows the next page on which one sees the selected part. That one stays selected, so another press shows the one after that. */
export function visitNext(surface: Surface): void {
  const { picked = "", visited = "" } = surface;
  const uses = usesOf(surface, picked);
  const next = uses[(uses.indexOf(visited) + 1) % uses.length];
  if (next !== undefined) {
    surface.lookFor(next);
    keepInSight(surface, next);
  }
}
/** "On 4 pages", or "Landing, 1 of 4" once somebody has gone there. */
export function saysUses(surface: Surface): string | undefined {
  const { picked = "", visited = "" } = surface;
  const uses = usesOf(surface, picked);
  const at = uses.indexOf(visited);
  if (at >= 0) {
    return `${visited.split(".")[0]}, ${at + 1} of ${uses.length}`;
  }
  return uses.length < 2
    ? uses.length === 0
      ? undefined
      : "On one page"
    : `On ${uses.length} pages`;
}
