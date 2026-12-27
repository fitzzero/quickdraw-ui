// What the small bar at the selected box shows: what that is, and what one can do with it.
import { arrowAt, entryAt } from "#bones/address";
import { type Box, speaks } from "#bones/tree";
import type { Groups, Item } from "#web/board/bar";
import {
  duplicate,
  elsewhere,
  onTop,
  othersOf,
  remove,
  turnAround,
  whatItCouldBe,
} from "#web/board/changes";
import type { Clipboard } from "#web/board/clipboard";
import type { Field } from "#web/board/field";
import { aboutSeveral, addingItems } from "#web/board/several-items";
import { goThere, manyOfPicked, nameOfPicked, statesOfPicked } from "#web/board/state-items";
import { WIDE } from "#web/board/style";
import type { Surface } from "#web/board/surface";

export { look, lookFirst, where } from "#web/board/look";
export { hintsOf } from "#web/board/several-items";
export { bringIntoSight } from "#web/board/sight";

/** What one can do with what is selected. Nothing comes back when that is nothing, or when somebody may only look. */
export function itemsOf(surface: Surface, field: Field, clipboard: Clipboard): Groups | undefined {
  const about =
    surface.canDraw &&
    (aboutSeveral({ surface, field, clipboard }) ??
      aboutArrow(surface, field) ??
      aboutPicked(surface, field, clipboard));
  const others: Item = {
    ...{ icon: "next", says: "Somewhere else", isSlim: true, isAway: !othersOf(surface) },
    onPress: () => elsewhere(surface),
  };
  // At most one of the two is there: nobody has just drawn a part that is used again.
  const comes = surface.picked === undefined ? [] : [others, goThere(surface)];
  return about ? { about, comes } : undefined;
}
const gone = (surface: Surface): Item => ({
  ...{ icon: "gone", says: "Delete", isSlim: true },
  onPress: () => remove(surface),
});
const edit = ({ ears }: Surface): Item => ({
  ...{ icon: "edit", says: "Everything about it", letter: "E", isSlim: true },
  onPress: () => ears.edit?.("turn"),
});
type About = NonNullable<Groups["about"]>;
/** Enter does the same as a press on it. */
const NAME = { icon: "name", isName: true, letter: "↵" } as const;
/** Nothing comes back when no arrow is selected. */
function aboutArrow(surface: Surface, field: Field): About | undefined {
  const { led = "", copy } = surface;
  const arrow = arrowAt(copy.shown, led);
  const says = arrow?.does || "What does it do?";
  return (
    arrow && [
      { ...NAME, says, onPress: () => field.change(led) },
      { icon: "turn", says: "Turn around", isSlim: true, onPress: () => turnAround(surface) },
      gone(surface),
    ]
  );
}
/** What one calls it. A button or a title is what it says, and its name stands in the editor. Enter does the same as a press. */
function calledNow(surface: Surface, field: Field, box: Box | undefined, words = ""): Item {
  const { picked = "", noted = "" } = surface;
  if (!box) {
    return { ...NAME, says: words, onPress: () => field.change(noted) };
  }
  const isSpoken = speaks(box.kind);
  return {
    ...NAME,
    ...(isSpoken ? { says: box.words ?? box.name, is: "Words" } : nameOfPicked(surface, box.name)),
    onPress: () => field.write(picked, !isSpoken),
  };
}
/** The same for a box and for a sentence. */
function aboutPicked(surface: Surface, field: Field, clipboard: Clipboard): About | undefined {
  const { picked, noted, copy, sentences, talk } = surface;
  const box = picked === undefined ? undefined : entryAt(copy.shown, picked)?.box;
  const words = sentences.named(noted);
  if (!box && !words) {
    return undefined;
  }
  const what: Item = {
    // Its sign is another one after each press in there, but the button stays.
    ...{ id: "what", icon: box ? (box.kind ?? "box") : "text", says: "What it is", isSlim: true },
    // A sentence is always one.
    ...{ isOff: !box, opens: whatItCouldBe(surface) },
  };
  const top: Item = {
    ...{ icon: "top", says: "On top", isSlim: true, isOn: box?.over !== undefined },
    // Only a box can lie on top of its page.
    isOff: !picked?.includes("."),
    onPress: () => onTop(surface),
  };
  const say: Item = {
    ...{ icon: "say", says: "Say something", isSlim: true, isOff: !box },
    // An app without threads still has the drawing, and that can say something at its boxes.
    onPress: () => picked !== undefined && (talk ? talk.begin(picked) : field.sayAt(picked)),
  };
  const again: Item = {
    ...{ icon: "again", says: "One more", isSlim: true, isOff: !box },
    onPress: () => duplicate(surface),
  };
  return [
    calledNow(surface, field, box, words?.says),
    // With one press, one gets out of there again.
    ...(surface.isAdding ? addingItems(surface) : []),
    // On a phone, the editor has what it is in its second line, and there is little room beside the name.
    ...(surface.pane.wide < WIDE ? [edit(surface)] : [what]),
    ...(surface.isAdding ? [] : addingItems(surface)),
    { icon: "copy", says: "Copy", isSlim: true, onPress: () => clipboard.copy() },
    again,
    gone(surface),
    say,
    top,
    statesOfPicked(surface, field),
    manyOfPicked(surface),
    ...(surface.pane.wide < WIDE ? [] : [edit(surface)]),
  ];
}
