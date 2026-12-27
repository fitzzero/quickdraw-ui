// A part or a page in one of its looks, with an example for all that code would say.
import { stateNow } from "#board/states";
import { writtenAt } from "#bones/address";
import type { Drawing } from "#draw/check";
import type { Filled } from "#draw/fill";
import type { Asked } from "#lab/address";
import type { Alone } from "#lab/alone";
import type { Look } from "#lab/looks";
import { choices, filledOf, ownOf, sample } from "#twin/sample";

export function filledFor(
  { tree, name }: Pick<Alone, "tree" | "name">,
  { open, states }: Pick<Look, "open" | "states">,
  { fields }: Pick<Asked, "fields">,
): Filled {
  const tops = choices(tree, name).filter((one) => !one.states && open.includes(one.path));
  const values = sample(tree, name, Object.fromEntries(tops.map(({ key }) => [key, true])), {
    ...(fields === "filled" && { give: (one) => ({ ...ownOf(one), ...filledOf(one) }) }),
    inState: ({ entry }) => {
      const is = stateNow(tree, states, writtenAt(tree, entry.path));
      return is === undefined ? [] : [is];
    },
  });
  return { drawing: tree as Drawing, screen: name, values };
}
