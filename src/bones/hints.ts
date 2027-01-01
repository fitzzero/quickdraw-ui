// What somebody should know about a drawing, although nothing in it is wrong or left out.
import { entryAt } from "#bones/address";
import { Parts } from "#bones/parts";
import type { Written } from "#bones/resolve";
import { type Saying, sayingIn, wrongIn } from "#bones/shown-as";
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
    const asked = new Set([...new Set(this.all.flatMap(({ as }) => as))].slice(0, MANY));
    const knows = knowing(tree, asked);
    return this.all.flatMap(({ line, path, as }) => {
      const box = entryAt(tree, now(path))?.box;
      const part = entryAt(tree, box?.same ?? "")?.box;
      if (!box || !part) {
        return [];
      }
      const states = knows(part);
      // Some of them couldn't stay. And a later line can have said something else, or have drawn that state.
      return as
        .filter((one) => asked.has(one) && asOf(box).includes(one) && !states.has(one))
        .map((one) => ({
          line,
          what: sayUnknown(box.same ?? "", one, states),
          isHint: true as const,
        }));
    });
  }
}
/**
 * Nobody draws more states than that in one part, or asks for more of them in one text. With thousands, each part of a long chain would
 * have to keep all of them, and it would take long to find the nearest one for each slip.
 */
const MANY = 100;
/**
 * Says in which states somebody can show a box, as `statesWithin` does, but for many of them. Anybody can send thousands of parts that
 * show each other, and a box for each. So each part is looked through once for all, and learns the rest from those that it shows. Of one
 * that knows more than `MANY`, it says so many, and all those that somebody has asked for.
 */
function knowing(tree: Tree, asked: ReadonlySet<string>): (box: Box) => ReadonlySet<string> {
  const [found, known] = [new Parts(), new Map<Box, ReadonlySet<string>>()];
  const learn = ({ states, parts }: Saying): ReadonlySet<string> => {
    const all = new Set<string>();
    for (const some of [states, ...[...parts].map((one) => known.get(one) ?? [])]) {
      for (const state of some) {
        if (all.size <= MANY || asked.has(state)) {
          all.add(state);
        }
      }
    }
    return all;
  };
  return (box) => {
    const top = found.partOf(tree, box);
    // Each part waits for those that it shows. Going into them from within it, one would get stuck in a long chain.
    const waiting: (readonly [part: Box, saying?: Saying])[] = [[top]];
    for (let next = waiting.pop(); next; next = waiting.pop()) {
      const [part, before] = next;
      if (before) {
        known.set(part, learn(before));
      } else if (!known.has(part)) {
        const saying = sayingIn(tree, part);
        waiting.push([part, saying]);
        saying.parts.forEach((one) => waiting.push([one]));
      }
    }
    return new Set([...wrongIn(top), ...(known.get(top) ?? [])]);
  };
}
function sayUnknown(part: string, state: string, known: ReadonlySet<string>): string {
  const guess = known.size > MANY ? undefined : nearestOf(state, [...known]);
  const ask = guess === undefined ? "" : `. Did you mean "${guess}"?`;
  return `nothing in "${part}" is only in "${state}"${ask}`;
}
