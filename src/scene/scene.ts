// A scene that code fills, with a camera of its own: what stands on a floor, and is as large as the data says. An app only gives its
// numbers. docs/scenes.md has all that somebody can do with it.
import { each } from "#draw/fill";
import type { Id } from "#engine/list";
import { closed, type Sketch } from "#engine/sketch";
import type { SceneOptions } from "#scene/given";
import { Living } from "#scene/living";
import { type Own, ownFor } from "#scene/own";
import { soundOf } from "#scene/sound";
import { toldOf } from "#scene/told";
import { itemsOf } from "#sketch/same";
import { KIT } from "#sketch/sketch";

/** The names in a scene are boxes of the drawing, so a look says how they look. */
export interface Scene extends Sketch {
  /** The name of each thing, for a box such as `Thing: button.many.placed`. */
  readonly names: ReturnType<typeof namesOf>;
  /** The names of the plots, for a box such as `Plot: text.many.placed`. */
  readonly marks: ReturnType<typeof marksOf>;
  /** For a button: to its front, right above and flat, or back into its depth. */
  readonly turn: () => void;
}
const namesOf = ({ things, chosen }: SceneOptions, own: Own) =>
  each(
    itemsOf(things),
    ({ id, name }, now) => ({ says: name, on: now === id, onPress: () => press(own, id) }),
    chosen,
  );
/** A row only runs when it says something else. So it may be an older scene that has made it, and the one on the page knows more. */
const press = ({ live, given }: Own, id: Id): void =>
  live ? live.press(id) : void given.onPress?.(id);
const marksOf = ({ plots = [] }: SceneOptions) => each(itemsOf(plots), ({ name }) => name);

/** So large it is on most pages. */
const USUAL = [900, 560] as const;
export function scene(asked: SceneOptions): Scene {
  const given = soundOf(asked);
  const own = ownFor(asked, given);
  return closed({
    ...{ says: given.says, isUsed: true, usual: USUAL, of: own, kit: KIT },
    table: () => toldOf(given),
    open: (wake?: () => void) => new Living(own, wake ?? (() => undefined)),
    ...{ names: namesOf(given, own), marks: marksOf(given) },
    turn: () => own.live?.turn(),
  });
}
