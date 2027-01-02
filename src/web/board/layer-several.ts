// What one can choose from in the editor. For several at once, that's what all of them have in common. Where they differ, it
// says so, and whatever somebody chooses is for all of them then.
import type { About } from "#board/about";
import type { AboutAll } from "#board/about-all";
import type { Could } from "#board/become";
import type { AsPart } from "#web/board/layer";
import type { Chip } from "#web/board/layer-chips";
import type { Asked, Lines } from "#web/board/layer-lines";
import type { Option } from "#web/board/popup";

/** Everything there is to say about several right now. */
export interface AboutSeveral {
  /** How many there are of what, such as "4 pages". */
  readonly says: string;
  /** What they are called. */
  readonly names: string;
  /** Sentences have nothing but their words. So there is nothing when there are only some of those. */
  readonly about: AboutAll | undefined;
  readonly made: AsPart | undefined;
}
type Ways = Pick<Asked, "look" | "want">;

/** What a box could be. The board shows what the mouse is over. */
export const optionsOf = (kinds: readonly Could[], { look, want }: Ways): readonly Option[] =>
  kinds.map(({ kind, says, isOn, isOff }) => ({
    ...{ says, isOn, isOff, icon: kind ?? "box" },
    onTry: (isThere) => look(isThere ? { do: "kind", kind } : undefined),
    onChoose: () => want({ do: "kind", kind }),
  }));
/** The states of a part that a box shows. The first chip is for one that the app shows in the right state by itself. */
export const chipsFor = (shows: About["shows"] = []): readonly Chip<string>[] => [
  {
    ...{ id: "", says: "As usual", isOn: !shows.some(({ isOn }) => isOn) },
    means: "The app says in which state it is. Here, one sees what the part itself shows",
  },
  ...shows.map(({ state, isOn, isLost }) => ({
    ...{ id: state, says: state, isOn },
    means: isLost ? `Nothing in this part is only in "${state}"` : `Here, it's always "${state}"`,
  })),
];
export function fillAll(
  lines: Lines,
  ways: Ways,
  { kinds, sizes, screens, flags }: AboutAll,
): void {
  lines.kind.show(optionsOf(kinds, ways), "different");
  lines.sizes.forEach((one, way) => one.show(sizes[way as 0 | 1], undefined));
  lines.screens.show(screens.map(({ screen, isOn }) => ({ id: screen, says: screen, isOn })));
  lines.flags.show(
    flags.map(({ flag, isOn, ...one }) => ({ ...one, id: flag, isOn: isOn ?? "different" })),
  );
}
