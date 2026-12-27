// Lines with which an agent changes a board, as it writes them in a chat. All of them count, or none.
import { tellBoard } from "#board/lines";
import type { Drawn, Says } from "#board/paste";
import { mainOf } from "#board/paste-places";
import { sayWrong } from "#board/paste-read";
import { inAnyOrder, isChange, meant } from "#board/paste-verbs";
import type { Lies } from "#board/rows";
import { doneOf } from "#board/stroke";
import { change, unlisted } from "#bones/lines";
import { rowsIn } from "#bones/text";

/** What such lines do, or which one is wrong and why. Nothing comes back when it's another kind of text. */
export function byLines(
  lies: Lies,
  text: string,
  isMarked: boolean,
  newId: () => string,
): Drawn | Says | undefined {
  const { tree } = lies;
  const rows = rowsIn(text).map((row) => ({ ...row, text: unlisted(row.text) }));
  const least = rows.reduce((so, { indent }) => Math.min(so, indent), Infinity);
  if (!rows.some((row) => row.indent === least && isChange(row.text, tree, isMarked))) {
    return undefined;
  }
  const lines = text.split("\n");
  for (const { line, indent, text: said } of rows) {
    lines[line - 1] = " ".repeat(indent) + meant(said, indent === least);
  }
  const { told, drawn, wrong } = inAnyOrder(lines, (some) => {
    const board = tellBoard(lies, some, newId);
    const boxes = change(tree, board.others);
    return { told: board, drawn: boxes, wrong: [...board.wrong, ...boxes.wrong] };
  });
  if (wrong.length > 0) {
    return { says: sayWrong(text, wrong) };
  }
  const { beside } = told;
  const words = beside.notes?.find(({ says }) => says !== null)?.id;
  const picks = mainOf(drawn.did, drawn.tree) ?? words ?? Object.keys(beside.places ?? {})[0];
  return { changes: doneOf(drawn), beside, ...(picks !== undefined && { picks }) };
}
