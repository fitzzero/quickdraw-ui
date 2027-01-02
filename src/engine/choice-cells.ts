// Synthesizes `<Choice>.Options` standing popups, virtualized `<Choice>.Option` row cells, and
// field-to-keyboard room bounds. Loaded only through `#choice-kit` so pages without `choice` pay
// nothing for it, and free of runtime imports from `cell.ts` or `nodes.ts` so `draw` stays slim.
import { partOf } from "#bones/address";
import type { Needed } from "#bones/needs";
import type { asIn as AsIn, Inner, insideAs as InsideAs } from "#bones/shown-as";
import { type Box, isOpenChoice, isSearchChoice, type Near } from "#bones/tree";
import type { Around } from "#engine/around";
import { EDGE, OPTIONS_CAP, roomIn, type Spans } from "#engine/beside";
import type { cellOf as CellOf } from "#engine/cell";
import type { Found, Node } from "#engine/nodes";
import type { Book, Cell, Cells } from "#engine/page";
import type { Skin } from "#skin/skin";

const OPTIONS_FLIP = 120;
const MOST = 20_000;

type RowFrame = [
  kids: readonly Inner[],
  around: readonly string[],
  known: readonly Needed[],
  pushed: boolean,
  at: number,
];
function lookupNeeded(
  maps: WeakMap<readonly Needed[], Map<Box, Needed>>,
  known: readonly Needed[],
  box: Box,
): Needed | undefined {
  if (known.length <= 16) {
    return known.find(({ entry }) => entry.box === box);
  }
  let map = maps.get(known);
  if (!map) {
    maps.set(known, (map = new Map()));
    for (const one of known) {
      if (!map.has(one.entry.box)) {
        map.set(one.entry.box, one);
      }
    }
  }
  return map.get(box);
}

export interface OptionsBuilder {
  readonly fresh: (one: Inner) => Omit<Node, "needed" | "scope">;
  readonly skinWantsOptions: (skin: Skin, addresses: readonly string[]) => boolean;
  readonly asIn: typeof AsIn;
  readonly insideAs: typeof InsideAs;
}

interface OptionsTarget {
  readonly choiceBox: Box;
  readonly optionPath: string;
  readonly scope: number;
  readonly to: Found;
  readonly choiceFor?: Node | undefined;
  readonly rowChoiceFor?: { readonly list: Node; readonly names: readonly string[] } | undefined;
  readonly addresses: readonly string[];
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
  const wants = (whole: Box, addresses: readonly string[]): boolean =>
    isSearchChoice(whole) || (hasSkinOptions && builder.skinWantsOptions(book.skin, addresses));
  for (const node of nodes.slice(1)) {
    if (node.needed?.group === "rows") {
      addRowOptions(book, root, nodes, node, wants, builder);
      continue;
    }
    const { whole, inside, over } = node;
    if (whole.kind !== "choice" || isOpenChoice(whole) || inside.length + over.length > 0) {
      continue;
    }
    const addresses = [partOf(book.tree, node.box), node.box].map(
      (one) => book.paths.get(one) ?? one.name,
    );
    if (wants(whole, addresses)) {
      addOptionsNodes(
        root,
        nodes,
        {
          choiceBox: node.box,
          optionPath: `${node.needed?.entry.path ?? node.box.name}.Option`,
          scope: node.scope,
          to: { node, names: [] },
          choiceFor: node,
          addresses,
        },
        builder.fresh,
      );
    }
  }
}

function maybeAddRowChoice(
  book: Book,
  root: Node,
  nodes: Node[],
  listNode: Node,
  one: Inner,
  needed: Needed | undefined,
  prefix: readonly string[],
  wants: (whole: Box, addresses: readonly string[]) => boolean,
  fresh: OptionsBuilder["fresh"],
): void {
  if (one.whole.kind !== "choice" || isOpenChoice(one.whole)) {
    return;
  }
  const addresses = [partOf(book.tree, one.box), one.box].map(
    (item) => book.paths.get(item) ?? item.name,
  );
  if (!wants(one.whole, addresses)) {
    return;
  }
  const names = [...prefix, one.box.name];
  addOptionsNodes(
    root,
    nodes,
    {
      choiceBox: one.box,
      optionPath: `${needed?.entry.path ?? one.box.name}.Option`,
      scope: 0,
      to: { node: listNode, names },
      rowChoiceFor: { list: listNode, names },
      addresses,
    },
    fresh,
  );
}

function addRowOptions(
  book: Book,
  root: Node,
  nodes: Node[],
  listNode: Node,
  wants: (whole: Box, addresses: readonly string[]) => boolean,
  { fresh, asIn, insideAs }: OptionsBuilder,
): void {
  const knownMaps = new WeakMap<readonly Needed[], Map<Box, Needed>>();
  const prefix: string[] = [];
  let visited = 0;
  const stack: RowFrame[] = [
    [
      insideAs(book.tree, listNode.box, listNode.as).all,
      listNode.as,
      listNode.needed?.inside ?? [],
      false,
      0,
    ],
  ];
  while (stack.length > 0 && visited < MOST) {
    const frame = stack[stack.length - 1] as RowFrame;
    if (frame[4] >= frame[0].length) {
      stack.pop();
      if (frame[3]) {
        prefix.pop();
      }
      continue;
    }
    const one = frame[0][frame[4]++] as Inner;
    if (one.whole.over !== undefined) {
      continue;
    }
    visited += 1;
    const needed = lookupNeeded(knownMaps, frame[2], one.box);
    maybeAddRowChoice(book, root, nodes, listNode, one, needed, prefix, wants, fresh);
    if (visited >= MOST) {
      continue;
    }
    const nextAround = asIn(one.whole, frame[1]);
    const nextKids = insideAs(book.tree, one.box, nextAround).all;
    if (nextKids.length > 0) {
      prefix.push(one.box.name);
      const nextKnown =
        needed && (needed.group === "part" || needed.group === "rows") ? needed.inside : frame[2];
      stack.push([nextKids, nextAround, nextKnown, true, 0]);
    }
  }
}

function addOptionsNodes(
  root: Node,
  nodes: Node[],
  target: OptionsTarget,
  fresh: OptionsBuilder["fresh"],
): void {
  const near: Near = { side: "below", to: target.choiceBox.name };
  const optionsBox: Box = { name: "Options", over: root.box.name, near: [near], scrolls: true };
  const optionBox: Box = { name: "Option", kind: "text", many: true };
  const statusBox: Box = { name: "Status", kind: "text" };
  const optionNeeded: Needed = {
    entry: { box: optionBox, path: target.optionPath },
    box: optionBox,
    key: "",
    group: "rows",
    isOptional: true,
    isMaybe: false,
    own: ["says", "on", "onPress"],
    states: [],
    inside: [],
  };
  const shared = { choiceFor: target.choiceFor, rowChoiceFor: target.rowChoiceFor };
  const optionsNode: Node = {
    ...fresh({ box: optionsBox, whole: optionsBox, as: [], always: undefined }),
    ...shared,
    needed: undefined,
    scope: target.scope,
    beside: [{ near, to: target.to }],
    isOptions: true,
    addresses: target.addresses.map((address) => `${address}.Options`),
  };
  const optionRowNode: Node = {
    ...fresh({ box: optionBox, whole: optionBox, as: [], always: undefined }),
    ...shared,
    needed: optionNeeded,
    scope: 0,
    within: optionsNode,
    isListOption: true,
    addresses: target.addresses.map((address) => `${address}.Option`),
  };
  const statusNode: Node = {
    ...fresh({ box: statusBox, whole: statusBox, as: [], always: undefined }),
    ...shared,
    needed: undefined,
    scope: 0,
    within: optionsNode,
    isOptionsStatus: true,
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

type MutableCell = { -readonly [K in keyof Cell]: Cell[K] };
export function linkChoiceCell(
  node: Node,
  cell: MutableCell,
  cells: readonly MutableCell[],
  numbersIn: (rows: Cells, names: readonly string[]) => readonly number[],
): void {
  const choice = node.choiceFor && cells[node.choiceFor.at];
  if (choice) {
    cell.choiceAt = choice.at;
    if (node.isOptions) {
      choice.optionsAt = cell.at;
    }
    return;
  }
  const { rowChoiceFor } = node;
  const listCell = rowChoiceFor && cells[rowChoiceFor.list.at];
  if (!rowChoiceFor || !listCell?.rows) {
    return;
  }
  const inner = numbersIn(listCell.rows, rowChoiceFor.names);
  cell.rowChoice = [listCell.at, ...inner];
  if (!node.isOptions) {
    return;
  }
  let target: MutableCell | undefined = listCell;
  for (const step of inner) {
    target = target?.rows?.cells[step] as MutableCell | undefined;
  }
  if (target) {
    target.pageOptionsAt = cell.at;
    target.pageListboxId = cells[cell.at + 1]?.id;
  }
}
