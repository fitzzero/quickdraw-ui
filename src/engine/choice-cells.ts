// Synthesizes `<Choice>.Options` standing popups, virtualized `<Choice>.Option` row cells, and
// field-to-keyboard room bounds. Loaded only through `#choice-kit` so pages without `choice` pay
// nothing for it, and free of runtime imports from `cell.ts` or `nodes.ts` so `draw` stays slim.
import { partOf } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { Inner } from "#bones/shown-as";
import { type Box, isOpenChoice, isSearchChoice, type Near } from "#bones/tree";
import type { Around } from "#engine/around";
import { EDGE, OPTIONS_CAP, roomIn, type Spans } from "#engine/beside";
import type { cellOf as CellOf } from "#engine/cell";
import type { Node } from "#engine/nodes";
import type { Book, Cell, Cells } from "#engine/page";
import type { Skin } from "#skin/skin";

const OPTIONS_FLIP = 120;

export interface OptionsBuilder {
  readonly fresh: (one: Inner) => Omit<Node, "needed" | "scope">;
  readonly skinWantsOptions: (skin: Skin, addresses: readonly string[]) => boolean;
}

export function addAllOptions(
  book: Book,
  isPage: boolean,
  root: Node,
  nodes: Node[],
  builder: OptionsBuilder,
): void {
  if (!book.hasCode || !isPage) {
    return;
  }
  const hasSkinOptions = book.skin.options !== undefined || book.skin.boxes !== undefined;
  for (const choiceNode of nodes.slice(1)) {
    const { whole, inside, over } = choiceNode;
    if (
      whole.kind !== "choice" ||
      isOpenChoice(whole) ||
      inside.length + over.length > 0 ||
      (!isSearchChoice(whole) && !hasSkinOptions)
    ) {
      continue;
    }
    const addresses = [partOf(book.tree, choiceNode.box), choiceNode.box].map(
      (one) => book.paths.get(one) ?? one.name,
    );
    if (isSearchChoice(whole) || builder.skinWantsOptions(book.skin, addresses)) {
      addOptionsNodes(root, nodes, choiceNode, addresses, builder.fresh);
    }
  }
}

function addOptionsNodes(
  root: Node,
  nodes: Node[],
  choiceNode: Node,
  choiceAddresses: readonly string[],
  fresh: OptionsBuilder["fresh"],
): void {
  const near: Near = { side: "below", to: choiceNode.box.name };
  const optionsBox: Box = { name: "Options", over: root.box.name, near: [near], scrolls: true };
  const optionBox: Box = { name: "Option", kind: "text", many: true };
  const statusBox: Box = { name: "Status", kind: "text" };
  const optionPath = `${choiceNode.needed?.entry.path ?? choiceNode.box.name}.Option`;
  const optionNeeded: Needed = {
    entry: { box: optionBox, path: optionPath },
    box: optionBox,
    key: "",
    group: "rows",
    isOptional: true,
    isMaybe: false,
    own: ["says", "on", "onPress"],
    states: [],
    inside: [],
  };
  const optionsNode: Node = {
    ...fresh({ box: optionsBox, whole: optionsBox, as: [], always: undefined }),
    needed: undefined,
    scope: choiceNode.scope,
    beside: [{ near, to: { node: choiceNode, names: [] } }],
    isOptions: true,
    choiceFor: choiceNode,
    addresses: choiceAddresses.map((address) => `${address}.Options`),
  };
  const optionRowNode: Node = {
    ...fresh({ box: optionBox, whole: optionBox, as: [], always: undefined }),
    needed: optionNeeded,
    scope: 0,
    within: optionsNode,
    isListOption: true,
    choiceFor: choiceNode,
    addresses: choiceAddresses.map((address) => `${address}.Option`),
  };
  const statusNode: Node = {
    ...fresh({ box: statusBox, whole: statusBox, as: [], always: undefined }),
    needed: undefined,
    scope: 0,
    within: optionsNode,
    isOptionsStatus: true,
    choiceFor: choiceNode,
  };
  optionsNode.inside.push(optionRowNode, statusNode);
  nodes.push(optionsNode, optionRowNode, statusNode);
}

/** The repeated `Option` row inside `<Choice>.Options`, with a fixed row height so 10,000 items virtualize cleanly. */
export function listOptionRowsOf(
  book: Book,
  node: Node,
  inRow: Around,
  makeCell: typeof CellOf,
): Cells {
  const rowNeeded: NonNullable<Node["needed"]> = {
    entry: node.needed?.entry ?? { box: node.box, path: node.box.name },
    box: node.box,
    key: "",
    isOptional: false,
    isMaybe: false,
    own: ["says", "on", "onPress"],
    states: [],
    inside: [],
  };
  const rowNode: Node = {
    ...node,
    choiceFor: undefined,
    needed: rowNeeded,
    scope: 0,
    within: undefined,
    inside: [],
    over: [],
    beside: [],
    at: 0,
  };
  const option = makeCell(book, rowNode, 0, { ...inRow, place: 0 });
  const by = Math.max(1, book.skin.larger ?? 1);
  option.size = [
    -1,
    Math.max(Math.round(option.look.high * by), option.look.padY * 2 + option.look.words.line),
  ];
  option.isWide = true;
  return {
    cells: [option],
    scopes: [{ up: -1, key: "", cell: 0 }],
    scrollers: [],
    placed: [],
    standing: [],
    hasStanding: false,
    reach: option.look.reach ?? 0,
    hasMistakes: false,
  };
}

/**
 * Side and clamped vertical budget for `<Choice>.Options`: caps height to 280 (unless overridden by
 * `cell.size[1]` or `cell.look.high`), flips above when room below is `< 120` and room above is
 * larger, and clamps to the chosen side so the list never slides over the field.
 */
export function optionsRoom(
  cell: Cell,
  [box]: readonly Spans[],
  [, [startY, endY]]: Spans,
): { readonly cap: number; readonly cell: Cell } {
  const defaultCap =
    cell.size[1] >= 0 ? cell.size[1] : cell.look.high > 0 ? cell.look.high : OPTIONS_CAP;
  const stand = cell.stands?.find((one) => one.way === 1);
  if (!box || !stand) {
    return { cap: Math.min(defaultCap, roomIn(endY - startY)), cell };
  }
  const [, [fieldTop, fieldBottom]] = box;
  const roomBelow = Math.max(0, endY - EDGE - (fieldBottom + stand.by));
  const roomAbove = Math.max(0, fieldTop - stand.by - (startY + EDGE));
  const goesAfter = !(roomBelow < OPTIONS_FLIP && roomAbove > roomBelow);
  const cap = Math.min(defaultCap, goesAfter ? roomBelow : roomAbove);
  if (goesAfter === stand.isAfter) {
    return { cap, cell };
  }
  return {
    cap,
    cell: {
      ...cell,
      stands: (cell.stands ?? []).map((one) =>
        one.way === 1 ? { ...one, isAfter: goesAfter } : one,
      ),
    },
  };
}
