// What the bar says about several that are selected at once, and the line below the tools about how one selects them.
import { countOf } from "#board/about-all";
import { isWords } from "#board/several";
import { addingOf, type Doing, mainOf } from "#web/board/acts";
import type { Groups, Item } from "#web/board/bar";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";
import type { Hint } from "#web/board/tools";

/** "4 pages", or "2 pages and a sentence". */
export function saysSeveral({ several, sheets }: Surface): string {
  const paths = several.filter((name) => !isWords(name));
  return countOf(sheets.all[0]?.laid, paths, several.length - paths.length);
}
/** The button with which a finger begins to select several, or ends that. */
export const addingItems = (surface: Surface): readonly Item[] =>
  addingOf(surface).map(({ icon, says, onChoose }) => ({
    // One sees the word that ends it, or nobody would know how to get out of there.
    ...{ id: "adding", icon, says, onPress: onChoose, isSlim: !surface.isAdding },
    id: surface.isAdding ? "done" : "adding",
  }));
/** Nothing comes back when it's one thing, or nothing. But whoever has begun to select several can always end that. */
export function aboutSeveral(doing: Doing): Groups["about"] {
  const { surface } = doing;
  const { several, isAdding, selected } = surface;
  if (several.length === 0) {
    const empty: Item = { icon: "several", says: "Nothing yet", isOff: true };
    return isAdding && selected === undefined ? [empty, ...addingItems(surface)] : undefined;
  }
  const edit: Item = {
    ...{ icon: "edit", says: "Everything about them", letter: "E", isSlim: true },
    onPress: () => surface.ears.edit?.("turn"),
  };
  const items = mainOf(doing).flatMap(({ icon, says, onChoose }): readonly Item[] =>
    icon === "done" || icon === "several" ? [] : [{ icon, says, onPress: onChoose, isSlim: true }],
  );
  const label: Item = { icon: "several", says: saysSeveral(surface), onPress: edit.onPress };
  return [label, ...addingItems(surface), ...items, edit];
}

/** What a finger does once "Several" is on. */
const TAPS: readonly Hint[] = [
  ["Tap", "takes one more, or lets it go"],
  ["Pull", "draws a frame around them"],
];
const MORE: readonly Hint[] = [["Shift", "one more, or one less"]];
/**
 * The line below the tools. Whoever has one thing selected needs no words for that, unless they have begun to pull something.
 * And without a keyboard, nobody has Shift.
 */
export function hintsOf(surface: Surface): readonly Hint[] {
  const { act, tools, isAdding, several, selected, pane, sheets, sentences } = surface;
  if (!tools.isSelecting) {
    return tools.now.hints;
  }
  if (act || tools.now !== tools.chosen) {
    return act ? (act.hints ?? []) : tools.now.hints;
  }
  const hasShift = pane.wide >= WIDE && matchMedia("(pointer: fine)").matches;
  if (isAdding || !hasShift) {
    return isAdding ? TAPS : [];
  }
  const isEmpty = sheets.all.length + sentences.all.length === 0;
  return several.length > 0 ? MORE : selected === undefined && !isEmpty ? tools.now.hints : [];
}
