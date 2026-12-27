// What stands in the bar of the tools. Where there is no room for all of them, the rest is behind "More".
import type { Groups, Item } from "#web/board/bar";
import type { Surface } from "#web/board/surface";
import { GROUPS, MORE, type Tool } from "#web/board/tools";

/** Whichever there is room for on a phone, the first ones first. Two fingers push the board there. */
const FIRST: readonly Tool["icon"][] = [
  ...([
    "pick",
    "page",
    "box",
    "text",
    "arrow",
    "try",
    "say",
    "button",
    "field",
    "picture",
  ] as const),
  "hand",
];
const inOrder = ({ icon }: Tool): number => FIRST.indexOf(icon === "screen" ? "page" : icon);

/** `count` is how many buttons there is room for. */
export function toolsOf({ tools }: Surface, count: number): Groups {
  const itemOf = (tool: Tool): Item => ({
    ...{ icon: tool.icon, says: tool.says, isSlim: true },
    ...{ letter: tool.keys.charAt(0).toUpperCase() },
    ...{ isOn: tool === tools.chosen, isKept: tool === tools.chosen && tools.isKept },
    onPress: () => tools.choose(tool),
  });
  const groups = GROUPS.map((group) => group.filter((tool) => tools.has(tool)));
  const all = groups.flat();
  const others = MORE.filter((tool) => tools.has(tool));
  const isFull = others.length > 0 || all.length > count;
  const best = [...all].sort((one, two) => inOrder(one) - inOrder(two));
  const stay = new Set(best.slice(0, isFull ? count - 1 : count));
  const behind = [...all.filter((tool) => !stay.has(tool)), ...others];
  // Whatever somebody has chosen in there is what they see.
  const chosen = behind.find((tool) => tool === tools.chosen);
  const more: Item = {
    ...{ icon: chosen?.icon ?? "more", id: "more", says: chosen?.says ?? "More", isSlim: true },
    ...{ isOn: chosen !== undefined, isKept: chosen !== undefined && tools.isKept },
    opens: behind.map((tool) => ({ ...itemOf(tool), id: `more ${tool.icon}`, isSlim: false })),
  };
  const shown = groups.map((group) => group.filter((tool) => stay.has(tool)).map(itemOf));
  return { always: isFull ? [...shown.slice(0, -1), [...(shown.at(-1) ?? []), more]] : shown };
}
