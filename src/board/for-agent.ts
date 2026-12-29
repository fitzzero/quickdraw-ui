// A whole board as a text for an agent that has never seen the language, and that nobody has to connect to anything.
// Its answer comes back by `paste.ts`.
import { BOARD_PAGE } from "#board/board-page";
import { type Lies, rowsOf, sayRows } from "#board/rows";
import { noteList } from "#board/split-lines";
import { short } from "#bones/address";
import { saidAs } from "#bones/names";
import { PAGE } from "#bones/page";
import { writeText } from "#bones/text";

const ASK = `This is a board on which we draw an app together, as boxes: its pages, what is on them, and the back end behind them. When I say what I want, answer with lines that change the board. I paste them on it just as you write them.

First say in a sentence or two what you change. Then give all lines in one block between \`\`\` marks, with nothing in there that explains them. If one line is wrong, none of them counts. So take only the words below.

A dialog, a menu or a note that lies over a page stands in that page: add Home.Sure: 440 wide, over Home, middle.

A part used again is drawn only once, so what stands in it has only that one address. When Shop has "Side: same as Home.Side", there is Home.Side.Logo, but no Shop.Side.Logo. An arrow can start at Shop.Side.

How a drawing is written:

`;

/** The whole board, and before that how one reads and writes it. */
export function forAgent(lies: Lies): string {
  const { tree, notes } = lies;
  if (tree.boxes.length === 0) {
    return `${ASK}${PAGE}\n${BOARD_PAGE}\nNothing is on the board yet.\n`;
  }
  const rows = rowsOf(lies);
  const heads = new Set(rows.map(({ says }) => says));
  const said = noteList(notes).flatMap(({ says, on, by, step }) => {
    const at =
      on === undefined
        ? ""
        : `: at ${saidAs(short(tree, on))}${by === undefined ? "" : `, by ${by}`}`;
    // What a step says stands nowhere on the board.
    return heads.has(says) || step ? [] : [JSON.stringify(says) + at];
  });
  return [
    `${ASK}${PAGE}\n${BOARD_PAGE}\nThe board right now:\n`,
    `\`\`\`\n${writeText(tree)}\`\`\`\n`,
    `Its rows, from top to bottom:\n\n${sayRows(rows)}\n`,
    ...(said.length > 0
      ? [`What stands beside the pages and at the boxes:\n\n${said.join("\n")}\n`]
      : []),
  ].join("\n");
}
