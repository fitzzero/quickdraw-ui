// Tabs and folds, recognized once from the arrows of a drawing. Two or more buttons in one box whose arrows show
// different states of another become tabs, and a button whose arrow says `unfolds` or `folds` becomes a fold.
import { entryAt } from "#bones/address";
import { isClosing, isFold } from "#bones/leads";
import { type Box, isMistake, isUsed, statesOf, type Tree } from "#bones/tree";
import type { Draft } from "#engine/grow";
import { insideAs, isIn, isList, type Node, nodeAt } from "#engine/nodes";
import type { Book, Cell } from "#engine/page";

/** A tab button, and which state of which pane it shows. */
export interface Tab {
  readonly paneId: number;
  readonly paneAt: number;
  readonly shows: number;
  readonly states: readonly string[];
  readonly tabs: readonly number[];
}
/** A state box that a fold button opens and closes in its place. */
export interface Fold {
  readonly id: number;
  readonly at: number;
}
interface Hit {
  readonly branch: Node;
  readonly pane: Node;
}

function topOf(node: Node): Node | undefined {
  for (let at: Node | undefined = node; at; at = at.within) {
    if (at.carrier) {
      return at;
    }
  }
  return undefined;
}
function hasRowState(tree: Tree, top: Pick<Node, "box" | "as">, names: readonly string[]): boolean {
  let current = top;
  for (const name of names) {
    const kid = insideAs(tree, current.box, current.as).all.find((one) => one.box.name === name);
    if (!kid) {
      return false;
    }
    if (!isMistake(kid.whole) && statesOf(kid.whole).length > 0) {
      return true;
    }
    current = kid;
  }
  return false;
}
function stateTargetOf(tree: Tree, nodes: readonly Node[], btn: Node, to: string): Hit | undefined {
  const found = nodeAt(tree, nodes, btn, to);
  const top = topOf(btn);
  if (
    !found ||
    topOf(found.node) !== top ||
    (found.names.length > 0 && hasRowState(tree, found.node, found.names))
  ) {
    return undefined;
  }
  for (let at: Node | undefined = found.node; at && at !== top; at = at.within) {
    if (!isMistake(at.whole) && statesOf(at.whole).length > 0) {
      const pane = at.within;
      return pane && !isIn(at, btn) && !isIn(btn, at) ? { branch: at, pane } : undefined;
    }
  }
  return undefined;
}
function buttonsByBox(tree: Tree, nodes: readonly Node[]): ReadonlyMap<Box, readonly Node[]> {
  const byBox = new Map<Box, Node[]>();
  for (const node of nodes) {
    if (node.whole.kind !== "button" || isList(node)) {
      continue;
    }
    for (
      let box: Box | undefined = node.box;
      box;
      box = box.same === undefined ? undefined : entryAt(tree, box.same)?.box
    ) {
      byBox.set(box, [...(byBox.get(box) ?? []), node]);
    }
  }
  return byBox;
}
function collectArrows(
  tree: Tree,
  nodes: readonly Node[],
  byBox: ReadonlyMap<Box, readonly Node[]>,
): {
  readonly leadsOf: ReadonlyMap<Node, readonly Hit[]>;
  readonly foldsOf: ReadonlyMap<Node, readonly Node[]>;
} {
  const leadsOf = new Map<Node, Hit[]>();
  const foldsOf = new Map<Node, Node[]>();
  for (const { from, to, does } of tree.arrows) {
    const buttons = isClosing(does) ? undefined : byBox.get(entryAt(tree, from)?.box as Box);
    if (!buttons) {
      continue;
    }
    const fold = isFold(does);
    for (const btn of buttons) {
      const hit = stateTargetOf(tree, nodes, btn, to);
      if (!hit) {
        continue;
      }
      if (fold) {
        const list = foldsOf.get(btn) ?? [];
        if (!list.includes(hit.branch)) {
          foldsOf.set(btn, [...list, hit.branch]);
        }
      } else {
        leadsOf.set(btn, [...(leadsOf.get(btn) ?? []), hit]);
      }
    }
  }
  return { leadsOf, foldsOf };
}
const isPlainBox = (node: Node, cell: Draft | undefined): cell is Draft =>
  Boolean(cell && !isUsed(node.whole.kind) && !cell.table && !cell.lined && !cell.isBetween);
const isPressedBox = ({ box, needed }: Pick<Cell, "box" | "needed">): boolean =>
  needed !== undefined &&
  (box.kind !== "picture" || needed.own.includes("onPress") || needed.group === "rows");

function paneForHolder(
  holder: Node,
  cells: readonly Draft[],
  leadsOf: ReadonlyMap<Node, readonly Hit[]>,
): Node | undefined {
  const holderCell = cells[holder.at];
  if (
    holder.inside.length < 2 ||
    holder.over.length > 0 ||
    !isPlainBox(holder, holderCell) ||
    isPressedBox(holderCell)
  ) {
    return undefined;
  }
  const pane = leadsOf.get(holder.inside[0] as Node)?.[0]?.pane;
  const isSeparate =
    pane !== undefined && pane !== holder && !isIn(holder, pane) && !isIn(pane, holder);
  return isSeparate && isPlainBox(pane, cells[pane.at]) ? pane : undefined;
}
function tabTargetsOf(
  holder: Node,
  pane: Node,
  cells: readonly Draft[],
  leadsOf: ReadonlyMap<Node, readonly Hit[]>,
  foldsOf: ReadonlyMap<Node, readonly Node[]>,
): readonly Node[] | undefined {
  const branches: Node[] = [];
  for (const kid of holder.inside) {
    const valid =
      kid.whole.kind === "button" && !isList(kid) && !foldsOf.has(kid) && !cells[kid.at]?.holdsUsed;
    const own = valid ? leadsOf.get(kid) : undefined;
    const first =
      own && own.length > 0 && own.every((hit) => hit.pane === pane) ? own[0] : undefined;
    if (!first) {
      return undefined;
    }
    branches.push(first.branch);
  }
  const distinct = new Set(branches.map((branch) => [...statesOf(branch.whole)].sort().join("\n")));
  return distinct.size >= 2 ? branches : undefined;
}
function markTabs(
  holder: Node,
  pane: Node,
  branches: readonly Node[],
  cells: readonly Draft[],
): void {
  const [holderCell, paneCell] = [cells[holder.at], cells[pane.at]];
  if (!holderCell || !paneCell) {
    return;
  }
  const tabs = holder.inside.map((kid) => kid.at);
  holderCell.tablist = true;
  paneCell.tabpanel ??= tabs;
  for (const [k, kid] of holder.inside.entries()) {
    const [kidCell, branch] = [cells[kid.at], branches[k]];
    if (kidCell && branch) {
      kidCell.tab = {
        paneId: paneCell.id,
        paneAt: pane.at,
        shows: branch.at,
        states: statesOf(branch.whole),
        tabs,
      };
    }
  }
}
function markFolds(foldsOf: ReadonlyMap<Node, readonly Node[]>, cells: readonly Draft[]): void {
  for (const [btn, branches] of foldsOf) {
    const btnCell = cells[btn.at];
    if (!btnCell || btnCell.tab) {
      continue;
    }
    const folds: Fold[] = [];
    for (const branch of branches) {
      const branchCell = cells[branch.at];
      if (branchCell) {
        branchCell.isFolded = true;
        folds.push({ id: branchCell.id, at: branch.at });
      }
    }
    if (folds.length > 0) {
      btnCell.folds = folds;
    }
  }
}
export function tellStates({ tree }: Book, nodes: readonly Node[], cells: readonly Draft[]): void {
  const byBox = buttonsByBox(tree, nodes);
  if (byBox.size === 0) {
    return;
  }
  const { leadsOf, foldsOf } = collectArrows(tree, nodes, byBox);
  for (const holder of nodes) {
    const pane = paneForHolder(holder, cells, leadsOf);
    const branches = pane && tabTargetsOf(holder, pane, cells, leadsOf, foldsOf);
    if (pane && branches) {
      markTabs(holder, pane, branches, cells);
    }
  }
  markFolds(foldsOf, cells);
}
