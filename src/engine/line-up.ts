// Iterative assembly of a screen's or row's flat cell list: lining up nested boxes, row lists,
// overlays, tables, and standing menus without call-stack growth proportional to part depth.
import { entryAt, partOf } from "#bones/address";
import { type Box, isMistake, isOpenChoice } from "#bones/tree";
import { type Around, aroundIn, holdsIn, isKeeping, resetAround } from "#engine/around";
import { cellOf, choiceKit, fillsAcross, optionRowsOf, tellStates, wholeList } from "#engine/cell";
import { type Draft, keepRoom, letGrow, noteRows } from "#engine/grow";
import {
  asIn,
  fresh,
  hasSomethingToDo,
  insideAs,
  isClosing,
  isIn,
  isList,
  type Node,
  nodeAt,
  read,
  type Read,
  wayTo,
} from "#engine/nodes";
import type { Book, Cell, Cells, Stand } from "#engine/page";
import { tableKit } from "#engine/table-kit";
import { skinWantsOptions } from "#skin/skin";

const hasPlace = (cell: Cell): boolean => cell.scrolls || cell.rolls !== undefined;
const isPlaced = ({ box, up, rows }: Cell): boolean =>
  box.placed === true && up >= 0 && rows === undefined;
const cellScrollsDown = ({ scrolls, box, along, table }: Cell): boolean =>
  scrolls && (box.scrolls === undefined ? (table ? 0 : 1) : box.wraps ? 1 : along) === 1;
const isHollowCell = (cell: Cell): boolean =>
  cell.isShared ||
  hasPlace(cell) ||
  (cell.box.kind === "choice" && !cell.holds && !cell.rows) ||
  cell.picks !== undefined ||
  cell.slide !== undefined;

type LineFrame = [
  node: Node,
  cell: Draft,
  around: Around,
  inner: Around,
  rests: number,
  isAloneChild: boolean,
  isOver: boolean,
  at: number,
];
type ListFinish = readonly [
  cells: Draft[],
  cell: Cell,
  parent: Cell,
  around: Around,
  isAlone: boolean,
];
type ListTask = [
  read: Read,
  around: Around,
  cells: Draft[],
  places: number,
  frames: LineFrame[],
  finish: ListFinish | undefined,
];

/**
 * The boxes of a screen, or of one row: as they're written, then what lies over what, then in line. `as` are the states that count
 * around the first one.
 */
export function listOf(
  book: Book,
  first: Box,
  code: Node["needed"],
  around: Around,
  as?: readonly string[],
  isPage = false,
): Cells {
  const tasks: ListTask[] = [];
  startTask(book, tasks, first, code, around, as, isPage);
  while (tasks.length > 0) {
    const task = tasks[tasks.length - 1] as ListTask;
    const frame = task[4][task[4].length - 1];
    if (!frame) {
      tasks.pop();
      const result = finishTask(book, task);
      if (!task[5]) {
        return result;
      }
      completeList(book, task[5], result);
      continue;
    }
    stepFrame(book, tasks, task, frame);
  }
  return finishTask(book, tasks[0] as ListTask);
}

function startTask(
  book: Book,
  tasks: ListTask[],
  first: Box,
  code: Node["needed"],
  around: Around,
  as: readonly string[] | undefined,
  isPage: boolean,
  finish?: ListFinish,
): void {
  const got = read(book.tree, first, code, as, (root, all) =>
    choiceKit().cells?.addAllOptions(book, isPage, root, all, {
      fresh,
      skinWantsOptions,
      asIn,
      insideAs,
    }),
  );
  const task: ListTask = [got, around, [], 0, [], finish];
  tasks.push(task);
  enterNode(book, tasks, task, got.nodes[0], { ...around, place: 0 }, undefined, false);
}

function finishTask(
  book: Book,
  [{ nodes, objects, standing }, around, cells, places]: ListTask,
): Cells {
  const placed = book.hasCode ? numberPlaced(cells, places) : [];
  linkCells(nodes, cells);
  if (book.tree.arrows.length > 0) {
    tellStates(book, nodes, cells);
  }
  for (const node of standing) {
    stand(cells, node);
    if (!node.isOptions) {
      tellButtons(book, nodes, cells, node, around.depth > 0);
    }
  }
  let reach = 0;
  for (const { look, rows } of cells) {
    reach = Math.max(reach, look.reach ?? 0, rows?.reach ?? 0);
  }
  return {
    cells,
    scopes: objects.map(({ up, key, node }) => ({ up, key, cell: node.at })),
    scrollers: cells.filter(hasPlace).map(({ at }) => at),
    placed,
    standing: standing.map(({ at }) => at),
    hasStanding: standing.length > 0 || cells.some(({ rows }) => rows?.hasStanding),
    reach,
    hasMistakes: cells.some(({ box, rows }) => rows?.hasMistakes ?? isMistake(box)),
  };
}

function completeList(
  book: Book,
  [cells, cell, parent, around, isAlone]: ListFinish,
  rows: Cells,
): void {
  const least = isHollowCell(cell) ? 0 : cell.look.padY * 2;
  const list = wholeList(cell, rows, parent, { isWide: around.isWide, least, isAlone });
  cells.push(list);
  letGrow(book.skin, list, rows.cells, [0], around.isTaking);
  noteRows(cells, list);
}

function stepFrame(book: Book, tasks: ListTask[], task: ListTask, frame: LineFrame): void {
  const [node, cell, around, inner, rests, isAloneChild, isOver] = frame;
  const cells = task[2];
  if (!isOver) {
    if (frame[7] < node.inside.length) {
      const kid = node.inside[frame[7]++] as Node;
      const isHeld = holdsIn(book.skin, node, inner.isKept, kid);
      // A row of a table shares nothing out. Its columns do.
      const isShared = rests > 1 && kid.whole.rest === true && !cell.lined;
      enterNode(book, tasks, task, kid, { ...inner, isHeld, isShared }, cell, isAloneChild);
      return;
    }
    settle(book, cells, node, cell, around.isKept, inner.isTaking);
    attachOptions(book, cells, node, cell, inner, around.isTaking);
    frame[6] = true;
    frame[7] = 0;
    return;
  }
  if (frame[7] < node.over.length) {
    const kid = node.over[frame[7]++] as Node;
    // What lies over a box that scrolls stays where it is.
    const own = { place: around.place, isInLow: false, isKept: false, isTaking: false };
    enterNode(book, tasks, task, kid, { ...inner, ...own, isAmong: undefined }, cell, false);
    return;
  }
  cell.end = cells.length;
  if (cell.table) {
    tableKit().boxes?.lineTable(cells, cell);
  }
  task[4].pop();
}

function enterNode(
  book: Book,
  tasks: ListTask[],
  task: ListTask,
  node: Node,
  around: Around,
  parent: Cell | undefined,
  isAlone: boolean,
): void {
  const cells = task[2];
  const at = cells.length;
  const { boxes } = tableKit();
  const cell =
    boxes && node.below && parent
      ? boxes.belowOf(node, book.next(), at, around, parent)
      : cellOf(book, node, at, around, parent);
  node.at = cell.at;
  const isWide = isWideCell(cell, around, parent);
  if (parent && isList(node)) {
    enterList(book, tasks, cells, node, cell, around, parent, isWide, isAlone);
    return;
  }
  if (isWide) {
    cell.isWide = true;
  }
  cells.push(cell);
  if (cell.table) {
    boxes?.goAcross(book, node, cell);
    resetAround();
  }
  const place = hasPlace(cell) ? (task[3] += 1) : around.place;
  if (cell.rolls !== undefined) {
    cell.rolls = place;
  }
  const inner = {
    ...aroundIn(cell, { ...around, place, isWide }),
    isHeld: false,
    isKept: isKeeping(book.skin, cell, around),
  };
  // A part used again takes the rest when that part says so.
  const rests = node.inside.filter((kid) => kid.whole.rest).length;
  task[4].push([node, cell, around, inner, rests, node.inside.length === 1, false, 0]);
}

function enterList(
  book: Book,
  tasks: ListTask[],
  cells: Draft[],
  node: Node,
  cell: Cell,
  around: Around,
  parent: Cell,
  isWide: boolean,
  isAlone: boolean,
): void {
  // A row counts its own boxes, so no number from out here means anything in there.
  const inRow = { ...around, isShared: false, isKept: false, isWide, inkFrom: undefined };
  if (node.isListOption) {
    const rows = choiceKit().cells?.listOptionRowsOf(book, node, inRow, cellOf);
    if (!rows) {
      return;
    }
    const option = rows.cells[0] as Cell;
    const list = wholeList({ ...cell, size: option.size }, rows, parent, {
      isWide: true,
      least: 0,
      isAlone: false,
    });
    list.isListOption = true;
    cells.push(list);
    noteRows(cells, list);
    return;
  }
  startTask(book, tasks, node.box, node.needed, inRow, node.as, false, [
    cells,
    cell,
    parent,
    around,
    isAlone,
  ]);
}

function attachOptions(
  book: Book,
  cells: Draft[],
  node: Node,
  cell: Draft,
  inner: Around,
  isTaking: boolean,
): void {
  if (isOpenChoice(node.whole) && !cell.holds) {
    cell.rows = optionRowsOf(book, node, cell, inner);
    letGrow(book.skin, cell, cell.rows.cells, [0], isTaking);
    noteRows(cells, cell);
  }
}

/** Tells a box what follows from all that stands in it. */
function settle(
  { skin }: Book,
  cells: readonly Draft[],
  node: Node,
  cell: Draft,
  isKept: boolean,
  isTaking: boolean,
): void {
  cell.shrinks ||= holdsShrinking(cell, node, cells);
  if (cell.shrinks && isKept) {
    keepRoom(skin, cell, cells);
  }
  const kids = node.inside.map((kid) => kid.at);
  if (cell.lined) {
    tableKit().boxes?.numberColumns(kids.map((one) => cells[one] as Draft));
  }
  letGrow(skin, cell, cells, kids, isTaking);
  settleClamp(
    cell,
    kids.map((one) => cells[one] as Draft),
  );
}

/** Whether a box can narrow in a row to let its own or a child's clamped words end in "…". */
const canClampShrink = (cell: Draft): boolean =>
  cell.box.over === undefined &&
  cell.size[0] < 0 &&
  (cell.clamp !== undefined || cell.holdsClamp === true);

const holdsClampIn = (cell: Draft, kids: readonly Draft[]): boolean =>
  cell.holds &&
  !cell.table &&
  !cell.lined &&
  !cell.wraps &&
  cell.box.scrolls === undefined &&
  cell.size[0] < 0 &&
  kids.some(canClampShrink);

function settleClamp(cell: Draft, kids: readonly Draft[]): void {
  if (holdsClampIn(cell, kids)) cell.holdsClamp = true;
  if (cell.along !== 0 || cell.wraps || cell.lined || cell.box.scrolls !== undefined) return;
  const flow = kids.filter((kid) => kid.box.over === undefined && !kid.box.rest && kid.size[0] < 0);
  if (!flow.some((kid) => kid.clamp !== undefined || kid.holdsClamp === true)) return;
  for (const kid of flow) {
    if (kid.clamp !== undefined || kid.holdsClamp === true) kid.gives = true;
    else if (kid.gives !== true) kid.gives = false;
  }
}

/** Whether something in a box gets smaller with it: what scrolls, or a box around that. Its own height comes from what is in it. */
const holdsShrinking = (cell: Draft, { inside }: Node, cells: readonly Draft[]): boolean =>
  !cellScrollsDown(cell) &&
  cell.size[1] < 0 &&
  inside.some((kid) => {
    const own = cells[kid.at];
    const isAsHigh = cell.along === 1 || (own?.sits[1] === "fill" && own.size[1] < 0);
    return own?.shrinks === true && isAsHigh;
  });

function isWideCell(cell: Cell, around: Around, parent: Cell | undefined): boolean {
  const isRestInRow =
    around.isInRow && !parent?.lined && cell.box.over === undefined && cell.box.rest === true;
  return (around.isWide && fillsAcross(cell, parent)) || (cell.size[0] >= 0 && !isRestInRow);
}

function linkCells(nodes: readonly Node[], cells: readonly Draft[]): void {
  for (const node of nodes) {
    const cell = cells[node.at];
    if (cell) {
      cell.within = node.within?.at ?? -1;
      choiceKit().cells?.linkChoiceCell(node, cell, cells, numbersIn);
    }
    const [text, own] = [cell, node.field && cells[node.field.at]];
    if (text && own) {
      text.field = own.at;
      own.texts = [...(own.texts ?? []), node.at];
    }
  }
}

/**
 * Whatever code gives a place has a number for that. So has all that is on it, but for what scrolls in there. Those numbers
 * come behind the ones of the boxes that scroll.
 */
function numberPlaced(cells: readonly Draft[], count: number): Cells["placed"] {
  return cells.filter(isPlaced).map(({ at, end, place: around }, k) => {
    for (let i = at; i < end; i += 1) {
      const cell = cells[i] as Draft;
      if (cell.place === around) {
        cell.place = count + k + 1;
      }
    }
    return { at, around };
  });
}

// --- what stands at another box

/** Now that every box has its number, what stands at another one can say at which. */
function stand(cells: readonly Draft[], { at, beside }: Node): void {
  const cell = cells[at] as Draft;
  const all = beside.map(({ near: { side, by }, to: { node, names } }): Stand => {
    const [way = 1, isAfter = true] = wayTo(side) ?? [];
    const { rows } = cells[node.at] as Draft;
    const numbers = [node.at, ...(rows ? numbersIn(rows, names) : [])] as const;
    return { way, isAfter, by: by ?? cell.look.apart, at: numbers };
  });
  // It's open for one row only. So a second box counts when it's in the same one, or in none.
  const [row = []] = all.map((one) => one.at).sort((one, other) => other.length - one.length);
  cell.stands = all.filter((one) => one.at.slice(0, -1).every((number, k) => number === row[k]));
  // How wide it may get there, beside.ts says.
  cell.over = undefined;
}

/** The numbers of a box in the rows of a list. */
function numbersIn(start: Cells, names: readonly string[]): readonly number[] {
  const result: number[] = [];
  let current = start;
  let at = 0;
  for (const wanted of names) {
    const around = at;
    const next = current.cells.find(({ within, box }) => within === around && box.name === wanted);
    if (next?.rows) {
      result.push(next.at);
      current = next.rows;
      at = 0;
    } else {
      at = next?.at ?? at;
    }
  }
  result.push(at);
  return result;
}

/**
 * The buttons of a menu: those from which an arrow leads to it, or else the box that it stands at. A few words on top,
 * such as a hint, are no menu. Only an arrow says that one opens them.
 */
function tellButtons(
  book: Book,
  nodes: readonly Node[],
  cells: readonly Draft[],
  menu: Node,
  isRow: boolean,
): void {
  const { tree } = book;
  const all = [partOf(tree, menu.box), menu.box];
  // A board can have hundreds of arrows, and their names say enough about most of them.
  const opens = tree.arrows.filter(
    ({ to, does }) =>
      all.some(({ name }) => to.endsWith(name)) &&
      !isClosing(does) &&
      all.includes(entryAt(tree, to)?.box as Box),
  );
  const starts = opens
    .flatMap(({ from }) => nodeAt(tree, nodes, menu, from) ?? [])
    .filter(({ node }) => !isIn(node, menu));
  const usual = hasSomethingToDo(tree, menu, book.toDo)
    ? menu.beside.slice(0, 1).map(({ to }) => to)
    : [];
  for (const { node, names } of starts.length > 0 ? starts : usual) {
    let button = cells[node.at] as Draft;
    for (const at of button.rows ? numbersIn(button.rows, names) : []) {
      button = button.rows?.cells[at] as Draft;
    }
    const isInRows = (cells[node.at] as Draft).rows !== undefined;
    const own = cells[menu.at] as Draft;
    const about = { id: own.id, at: isInRows ? undefined : menu.at, isOne: !isRow };
    button.menus = [...(button.menus ?? []), about];
    own.isMenu = !isRow;
  }
}
