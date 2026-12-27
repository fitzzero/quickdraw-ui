// Which boxes of a page do something when somebody presses them, by the class of their elements. What an arrow means is up
// to the package. So a page does the same here and on a board where somebody tries it.
import type { Tree } from "@fitzzero/quickdraw-ui/bones";
import { type Cells, prepare } from "@fitzzero/quickdraw-ui/engine";
import { bones } from "@fitzzero/quickdraw-ui/skin";
import { type Step as AnyStep, stepsFrom } from "@fitzzero/quickdraw-ui/web/try";

/** Something on top comes or goes, or another page opens. The lab has no line for what a drawing can't do alone. */
export type Step = Exclude<AnyStep, { readonly does: "say" }>;

/** What a press on each element of a page does, by the element's class. */
export function stepsOf(tree: Tree, screen: string): ReadonlyMap<string, Step> {
  const steps = new Map<string, Step>();
  const walk = ({ cells }: Cells): void => {
    for (const { id, needed, rows } of cells) {
      // For a list, that's each of its rows.
      const [first] = rows?.cells ?? [];
      const step =
        needed && stepsFrom(tree, screen, needed.entry).find(({ does }) => does !== "say");
      if (step && step.does !== "say") {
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
