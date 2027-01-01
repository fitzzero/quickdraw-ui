// What somebody should know about a drawing, although nothing in it is wrong or left out.
import { entryAt } from "#bones/address";
import type { Written } from "#bones/resolve";
import { statesWithin } from "#bones/shown-as";
import type { WrongLine } from "#bones/text";
import { asOf, type Box, type Tree } from "#bones/tree";
import { nearestOf } from "#bones/words";

/** A line that says in which states one sees the part that a box shows. */
interface Said {
  readonly line: number;
  readonly path: string;
  readonly as: readonly string[];
}
/**
 * Names the states that nothing in a part knows, although a box shows that part in them. They stay in the drawing: somebody can still
 * draw such a state, or has only just taken its last box away. Until then, one sees the part as usual.
 */
export class Hints {
  private readonly all: Said[] = [];

  add(one: Said): void {
    this.all.push(one);
  }
  /** Hears of all boxes that somebody has just written. */
  from(written: Written, lineOf: (of: Box) => number): void {
    for (const [path, box] of written) {
      if (box.as !== undefined) {
        this.add({ line: lineOf(box), path, as: asOf(box) });
      }
    }
  }

  /** All of them, once the drawing is finished. `now` says where a box is by then. */
  in(tree: Tree, now = (path: string): string => path): readonly WrongLine[] {
    // Thousands of boxes can show the same part. So this looks through it once for all of them.
    const known = new Map<Box, ReadonlySet<string>>();
    return this.all.flatMap(({ line, path, as }) => {
      const box = entryAt(tree, now(path))?.box;
      const part = entryAt(tree, box?.same ?? "")?.box;
      if (!box || !part) {
        return [];
      }
      const states = known.get(part) ?? statesWithin(tree, part);
      known.set(part, states);
      // Some of them couldn't stay. And a later line can have said something else, or have drawn that state.
      return as
        .filter((one) => asOf(box).includes(one) && !states.has(one))
        .map((one) => ({
          line,
          what: sayUnknown(box.same ?? "", one, states),
          isHint: true as const,
        }));
    });
  }
}
/** Nobody draws more of them in one part. With thousands, it would take long to find the nearest one for each slip. */
const MANY = 100;
function sayUnknown(part: string, state: string, known: ReadonlySet<string>): string {
  const guess = known.size > MANY ? undefined : nearestOf(state, [...known]);
  const ask = guess === undefined ? "" : `. Did you mean "${guess}"?`;
  return `nothing in "${part}" is only in "${state}"${ask}`;
}
