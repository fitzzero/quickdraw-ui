// What a scene is for whoever can't see it: the same things as a list of buttons, plot by plot. Each says by a name for which thing
// it stands, and that's made of its `id`. A number in the list would be another thing's as soon as one before it is gone.
import type { Id } from "#engine/list";
import type { SceneOptions, Thing } from "#scene/given";
import { type Home, homesOf } from "#scene/plots";
import { clean } from "#twin/html";

export const saysOf = ({ says, name }: Thing): string => says ?? name;
/** The number 5 and the text "5" are two things. */
export const toldFor = (id: Id): string => JSON.stringify(id);
/** As many digits as somebody can keep in mind. */
const short = (amount: number): string => String(Number(amount.toPrecision(3)));
/** What a plot is called for whoever can't see that it's too full. */
export const calledFor = ({ plot, taken, isFull }: Home): string =>
  plot.says ??
  (isFull ? `${plot.name}: ${short(taken)} of ${short(plot.size)}, too full` : plot.name);
export function toldOf({ things, plots = [], onPress }: SceneOptions): string {
  const homes = new Map(plots.map(({ id }) => [id, [] as string[]]));
  const others: string[] = [];
  for (const thing of things) {
    const says = saysOf(thing);
    if (says !== "") {
      const about = `type="button" tabindex="-1" data-told="${clean(toldFor(thing.id))}"${onPress ? "" : ' aria-disabled="true"'}`;
      const home = thing.on === undefined ? undefined : homes.get(thing.on);
      (home ?? others).push(`<li><button ${about}>${clean(says)}</button></li>`);
    }
  }
  const listOf = (all: readonly string[], name: string): string =>
    all.length === 0
      ? ""
      : `<ul${name === "" ? "" : ` aria-label="${clean(name)}"`}>${all.join("")}</ul>`;
  const all = plots.length > 0 ? homesOf({ plots, things }) : [];
  const lists = all.map((home) => listOf(homes.get(home.plot.id) ?? [], calledFor(home)));
  return lists.join("") + listOf(others, "");
}
/** The thing with this name, as long as it's there. */
export const thingTold = ({ things }: SceneOptions, name: string | undefined): Thing | undefined =>
  name === undefined ? undefined : things.find(({ id }) => toldFor(id) === name);
