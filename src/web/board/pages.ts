// "Pages" in the bar: all of them in a list, in the order in which they lie on the board, and a field above it.
// Typing there keeps those that have these letters. A press on one flies there.
import type { Item } from "#web/board/bar";
import { look, rowsOn } from "#web/board/look";
import type { Surface } from "#web/board/surface";

/** With so few of them, one finds each by looking. */
const FEW = 3;
const hasMany = ({ sheets }: Surface): boolean => sheets.all.length > FEW;

/** What of this stands in the bar. */
export function pagesOf(surface: Surface): readonly Item[] {
  if (!hasMany(surface)) {
    return [];
  }
  const field = fields.get(surface) ?? newField(surface);
  fields.set(surface, field);
  const onClose = (): void => {
    field.value = "";
    surface.ears.refresh();
  };
  const opens = listOf(surface, field.value.trim());
  return [{ icon: "pages", says: "Pages", isList: true, head: field, opens, onClose }];
}
/** A key opens the list, whatever is selected, and closes it again. Says whether there is one. */
export function turnPages(surface: Surface): boolean {
  if (!hasMany(surface)) {
    return false;
  }
  if (surface.selected !== undefined) {
    surface.pick(undefined);
  }
  surface.ears.turnPages?.();
  return true;
}
/** Ctrl+K, or Cmd+K on a Mac. */
export const isFind = ({ key, ctrlKey, metaKey, shiftKey, altKey }: KeyboardEvent): boolean =>
  (ctrlKey || metaKey) && !shiftKey && !altKey && key.toLowerCase() === "k";

/** Row by row, each of them below its heading, and only those that have these letters. */
function listOf(surface: Surface, letters: string): readonly Item[] {
  const to = (page: string): Item => ({
    ...{ icon: "screen", id: `page ${page}`, says: page },
    onPress: () => {
      surface.pick(page);
      look(surface, page);
    },
  });
  const found = rowsOn(surface).flatMap(({ head, pages }, k): readonly Item[] => {
    const kept = pages.filter(({ key }) => key.toLowerCase().includes(letters.toLowerCase()));
    const [says] = (head?.note?.says ?? "").split("\n");
    const isTitled = says && kept.length > 0;
    return [...(isTitled ? [heading(`row ${k}`, says)] : []), ...kept.map(({ key }) => to(key))];
  });
  return found.length > 0 ? found : [heading("nothing", "No page is called that.")];
}
const heading = (id: string, says: string): Item => ({ icon: "text", id, says, isHeading: true });

/** The field above the list, for each board. */
const fields = new WeakMap<Surface, HTMLInputElement>();
function newField(surface: Surface): HTMLInputElement {
  const field = document.createElement("input");
  field.placeholder = "Find a page";
  field.setAttribute("aria-label", field.placeholder);
  Object.assign(field, { autocomplete: "off", spellcheck: false, enterKeyHint: "go" });
  field.addEventListener("input", () => surface.ears.refresh());
  // The bar leaves the focus where it is, and here a press is for the letters.
  for (const name of ["pointerdown", "mousedown"]) {
    field.addEventListener(name, (event) => event.stopPropagation());
  }
  // The board has keys of its own, such as one that takes a stroke back. Here that's about the letters.
  field.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !isFind(event)) {
      event.stopPropagation();
    }
  });
  return field;
}
