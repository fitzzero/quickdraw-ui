// What a scene is for whoever can't see it: the same things as a list of buttons, plot by plot. Each has the number of its thing.
import type { Given, Thing } from "#scene/given";
import { clean } from "#twin/html";

export const saysOf = ({ says, name }: Thing): string => says ?? name;
export function toldOf({ things, plots = [], onPress }: Given): string {
  const homes = new Map(plots.map(({ id }) => [id, [] as string[]]));
  const others: string[] = [];
  for (const [nth, thing] of things.entries()) {
    const says = saysOf(thing);
    if (says !== "") {
      const about = `type="button" tabindex="-1" data-told="${nth}"${onPress ? "" : ' aria-disabled="true"'}`;
      const home = thing.on === undefined ? undefined : homes.get(thing.on);
      (home ?? others).push(`<li><button ${about}>${clean(says)}</button></li>`);
    }
  }
  const listOf = (all: readonly string[], name: string): string =>
    all.length === 0
      ? ""
      : `<ul${name === "" ? "" : ` aria-label="${clean(name)}"`}>${all.join("")}</ul>`;
  return (
    plots.map(({ id, name }) => listOf(homes.get(id) ?? [], name)).join("") + listOf(others, "")
  );
}
/** Which of all things that is, and which number it has. */
export const numberOf = ({ things }: Given, id: Thing["id"] | undefined): number | undefined => {
  const nth = things.findIndex((thing) => thing.id === id);
  return nth < 0 ? undefined : nth;
};
