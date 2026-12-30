// Lines with which an agent changes a board, as it writes them in a chat. All of them count, or none.
import { tellBoard, type ToldBoard, withNames } from "#board/lines";
import type { Drawn, Says } from "#board/paste";
import { mainOf } from "#board/paste-places";
import { sayWrong } from "#board/paste-read";
import { clearer, inAnyOrder, isChange, isStep, meant, pagesWith } from "#board/paste-verbs";
import type { Lies } from "#board/rows";
import { targetAtStep } from "#board/since";
import { doneOf } from "#board/stroke";
import { change, unlisted } from "#bones/lines";
import { rowsIn, type WrongLine } from "#bones/text";

interface Made {
  readonly drawn: ReturnType<typeof change>;
  readonly wrong: readonly WrongLine[];
}
const moreClearly = (
  lines: readonly string[],
  { drawn: { did }, wrong }: Made,
): readonly string[] | undefined => {
  const added = did.flatMap((one) => (one.done.do === "add" ? (targetAtStep(one) ?? []) : []));
  return clearer(lines, wrong, added);
};

/** What such lines do, or which one is wrong and why. Nothing comes back when it's another kind of text. */
export function byLines(
  lies: Lies,
  text: string,
  isMarked: boolean,
  newId: () => string,
): Drawn | Says | undefined {
  const { tree } = lies;
  const named = withNames(lies, text);
  const rows = rowsIn(named).map((row) => ({ ...row, text: unlisted(row.text) }));
  const least = rows.reduce((so, { indent }) => Math.min(so, indent), Infinity);
  const first = rows.filter(({ indent }) => indent === least);
  if (!first.some((row) => isChange(row.text, lies, isMarked))) {
    return undefined;
  }
  const lines = named.split("\n");
  const pages = pagesWith(
    tree,
    first.map((row) => row.text),
  );
  for (const { line, indent, text: said } of rows) {
    lines[line - 1] = " ".repeat(indent) + meant(said, indent === least, tree, pages);
  }
  const tell = (some: string): Made & { readonly told: ToldBoard } => {
    const told = tellBoard(lies, some, newId);
    const drawn = change(tree, told.others);
    return { told, drawn, wrong: [...told.wrong, ...drawn.wrong] };
  };
  // A step comes after all boxes anyway, and two that go after the same one come in the order of their lines.
  const isFixed = (said: string): boolean => isStep(said, tree);
  let made = inAnyOrder(lines, tell, isFixed);
  for (let next = moreClearly(lines, made); next; next = moreClearly(next, made)) {
    made = inAnyOrder(next, tell, isFixed);
  }
  const { told, drawn, wrong } = made;
  if (wrong.length > 0) {
    return { says: sayWrong(text, wrong) };
  }
  const { beside } = told;
  // A step stands nowhere on the board, so nobody can select it.
  const words = beside.notes?.find(({ says, step }) => says !== null && !step)?.id;
  const picks = mainOf(drawn.did, drawn.tree) ?? words ?? Object.keys(beside.places ?? {})[0];
  return { changes: doneOf(drawn), beside, ...(picks !== undefined && { picks }) };
}
