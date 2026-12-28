// What the bar says about several that are selected at once, and the line below the tools about how one selects them.
import { aboutAll, countOf, type One } from "#board/about-all";
import { idIn, isWords } from "#board/several";
import { addingOf, type Doing, mainOf } from "#web/board/acts";
import type { Groups, Item } from "#web/board/bar";
import type { AboutSeveral } from "#web/board/layer-several";
import { WIDE } from "#web/board/style";
import { asPart } from "#web/board/parts";
import type { Surface } from "#web/board/surface";
import type { Hint } from "#web/board/tools";

/** "4 pages", or "2 pages and a sentence". */
export function saysSeveral({ several, sheets }: Surface): string {
  const paths = several.filter((name) => !isWords(name));
  return countOf(sheets.all[0]?.laid, paths, several.length - paths.length);
}
/** The boxes or pages of several that are selected, each on its page as it is right now. */
export const onesOf = (surface: Surface): readonly One[] =>
  surface.several.flatMap((name) => {
    const laid = isWords(name) ? undefined : surface.sheetNamed(name.split(".")[0])?.laid;
    return laid ? [{ path: name, laid }] : [];
  });
/** Nothing comes back when it's only one. */
export function aboutAllOf(surface: Surface): AboutSeveral | undefined {
  const all = onesOf(surface);
  // A sentence is called by its first words, and boxes by what they are called in their page.
  const names = surface.several.map((name) =>
    isWords(name)
      ? JSON.stringify(surface.copy.notes.get(idIn(name))?.says.split("\n")[0] ?? "")
      : name.slice(name.indexOf(".") + 1),
  );
  return names.length > 0
    ? {
        ...{ says: saysSeveral(surface), names: names.join(", "), about: aboutAll(all) },
        made: asPart(surface),
      }
    : undefined;
}
/** The button with which a finger begins to select several, or ends that. */
export const addingItems = (surface: Surface): readonly Item[] =>
  addingOf(surface).map(({ icon, says, onChoose }) => ({
    // One sees the word that ends it, or nobody would know how to get out of there.
    ...{ icon, says, onPress: onChoose, isSlim: !surface.isAdding },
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
  const label: Item = {
    ...{ icon: "several", says: saysSeveral(surface), onPress: edit.onPress },
    // There is no room for a sign on a phone.
    isBare: surface.pane.wide < WIDE,
  };
  return [label, ...addingItems(surface), ...items, edit];
}

/** What a finger does once "Several" is on. */
const TAPS: readonly Hint[] = [
  ["Tap", "takes one more, or lets it go"],
  ["Pull", "draws a frame around them"],
];
const MORE: readonly Hint[] = [["Shift", "one more, or one less"]];
/** What a mouse does with a look of a part, while it's over one. Whoever can't draw can only look at it. */
function forLook({ library, canDraw }: Surface): readonly Hint[] {
  const all: readonly Hint[] = [
    ["Click", "shows it in the part"],
    ["Pull", "puts it into a page"],
  ];
  return library?.hovered ? all.slice(0, canDraw ? 2 : 1) : [];
}
/**
 * The line below the tools. Whoever has one thing selected needs no words for that, unless they have begun to pull something.
 * And without a keyboard, nobody has Shift.
 */
export function hintsOf(surface: Surface): readonly Hint[] {
  const { act, tools, isAdding } = surface;
  if (!tools.isSelecting) {
    return tools.now.hints;
  }
  if (act || tools.now !== tools.chosen) {
    return act ? (act.hints ?? []) : tools.now.hints;
  }
  const look = forLook(surface);
  return isAdding ? TAPS : look.length > 0 ? look : withShift(surface);
}
function withShift({
  tools,
  several,
  selected,
  pane,
  sheets,
  sentences,
}: Surface): readonly Hint[] {
  const hasShift = pane.wide >= WIDE && matchMedia("(pointer: fine)").matches;
  const isEmpty = sheets.all.length + sentences.all.length === 0;
  if (!hasShift || (several.length === 0 && (selected !== undefined || isEmpty))) {
    return [];
  }
  return several.length > 0 ? MORE : tools.now.hints;
}
