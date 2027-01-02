// For tests only: what each press on a page does, so that two drawings can be compared. It counts where one sees a box, and
// not where it's written.
import { entryAt, join, partAt, writtenAt } from "#bones/address";
import type { Tree } from "#bones/tree";
import { choices } from "#twin/sample";
import { stepsFrom } from "#twin/steps";

interface Seen {
  /** Where one sees the box on the page, such as `Home.Bar.More`. */
  readonly path: string;
  /** Where it's written, and before that all in which it stands. */
  readonly at: string;
}
/** All that one sees on a page, also in what it repeats. */
function seenOn(tree: Tree, page: string): readonly Seen[] {
  const found: Seen[] = [];
  const walk = (address: string, path: string, home: string): void => {
    const box = entryAt(tree, address)?.box;
    if (box) {
      found.push({ path, at: home + address });
      const part = partAt(tree, address, box);
      const inner = part === address ? home : `${home}${address}/`;
      for (const { name } of entryAt(tree, part)?.box.inside ?? []) {
        walk(join(part, name), join(path, name), inner);
      }
    }
  };
  walk(page, page, "");
  return found;
}
const last = (at: string): string => at.split("/").at(-1) ?? at;

/** What every press does there, by where one sees the box. A press that does nothing isn't among them. */
export function pressesOn(tree: Tree, page: string): ReadonlyMap<string, string> {
  /** Where one sees what `choices` calls by this key. */
  const topOf = (on: string, key: string | undefined): string => {
    const { path } = choices(tree, on).find((one) => one.key === key) ?? {};
    const all = seenOn(tree, on).filter(({ at }) => last(at) === path);
    return all.map((one) => one.path).join(" or ");
  };
  const stateBoxOf = (on: string, box: string): string => {
    const clean = box.replace(/\/\d+(?=\/|$)/g, "");
    const all = seenOn(tree, on);
    const exact = all.filter(({ at }) => at === clean);
    const matched =
      exact.length > 0 ? exact : all.filter(({ at }) => writtenAt(tree, last(at)) === clean);
    return matched.map((one) => one.path).join(" or ") || box;
  };
  return new Map(
    seenOn(tree, page).flatMap(({ path, at }) => {
      const from = entryAt(tree, last(at));
      const steps = from ? stepsFrom(tree, page, from, at) : [];
      const says = steps.map((step) => {
        switch (step.does) {
          case "say":
            return `says ${step.says}`;
          case "go":
            return `goes to ${step.screen}${step.key === undefined ? "" : `, with ${topOf(step.screen, step.key)}`}`;
          case "state":
          case "fold": {
            const state = Array.isArray(step.state)
              ? step.state.join(" & ")
              : (step.state ?? "none");
            return `${step.does === "fold" ? "folds" : "sets"} ${stateBoxOf(page, step.box)} to ${state}`;
          }
          default:
            return `${step.does}s ${topOf(page, step.key)}`;
        }
      });
      return says.length > 0 ? [[path, says.join(", ")] as const] : [];
    }),
  );
}

/** A press that does something else in one drawing than in another one. Without `was` or `is`, it does nothing there. */
interface Other {
  readonly path: string;
  readonly was?: string | undefined;
  readonly is?: string | undefined;
}
/** All of them, on every page. */
export const othersIn = (before: Tree, after: Tree): readonly Other[] =>
  before.boxes.flatMap(({ name, kind }) => {
    if (kind !== "screen") {
      return [];
    }
    const [had, has] = [pressesOn(before, name), pressesOn(after, name)];
    return [...new Set([...had.keys(), ...has.keys()])]
      .map((path) => ({ path, was: had.get(path), is: has.get(path) }))
      .filter(({ was, is }) => was !== is);
  });
