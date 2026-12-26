// A press follows the arrow of the drawing. So a page can be tried out before any code fills it.
import { type Entry, find, type Tree } from "@fitzzero/quickdraw-ui/bones";
import { type Cells, prepare } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { choices } from "@fitzzero/quickdraw-ui/twin";

/** What an arrow does: something on top comes or goes, or another page opens. */
export type Step =
  | { readonly does: "show" | "hide"; readonly key: string }
  | { readonly does: "go"; readonly screen: string };

/** What a press on each element of a page does, by the element's class. */
export function stepsOf(tree: Tree, screen: string): ReadonlyMap<string, Step> {
  const steps = new Map<string, Step>();
  const walk = ({ cells }: Cells): void => {
    for (const { id, needed, rows } of cells) {
      // For a list, that's each of its rows.
      const [first] = rows?.cells ?? [];
      const step = needed && stepOf(tree, screen, needed.entry);
      if (step) {
        steps.set(`b${first?.id ?? id}`, step);
      }
      if (rows) {
        walk(rows);
      }
    }
  };
  walk(prepare(tree, screen, bones));
  return steps;
}
function stepOf(tree: Tree, screen: string, from: Entry): Step | undefined {
  const starts = startsOf(tree, from);
  const arrow = tree.arrows.find((one) => starts.includes(one.from));
  if (!arrow) {
    return undefined;
  }
  const { path } = find(tree, arrow.to);
  const onTop = choices(tree, screen).find((one) => one.path === path && !one.states);
  if (onTop) {
    return { does: /clos|hid/.test(arrow.does) ? "hide" : "show", key: onTop.key };
  }
  const [other = path] = path.split(".");
  return other === screen ? undefined : { does: "go", screen: other };
}
/** A part used again has its own arrows and those of the part. */
const startsOf = (tree: Tree, { path, box }: Entry): readonly string[] => [
  path,
  ...(box.same === undefined ? [] : startsOf(tree, find(tree, box.same))),
];
