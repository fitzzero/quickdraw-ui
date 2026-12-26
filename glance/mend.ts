// Puts an answer right whose brackets or tags don't match. Its indentation says what was meant:
// who forgets one end hasn't put everything behind it into another box. Marks and Blocks are
// read by their indentation anyway, so a forgotten end has to cost as much as a forgotten line.

/** Something in a line that starts a block or ends one. */
export interface Mark {
  readonly at: number;
  readonly text: string;
  /** What ends the block. Missing when this is an end itself. */
  readonly end?: string;
}

/** How a language writes its blocks. */
export interface Blocks {
  /** The starts and the ends in a line, in their order. */
  readonly marksIn: (row: string) => readonly Mark[];
  /** What stands between an end and a line so far from the left. */
  readonly between: (indent: number) => string;
  /** Whether a line only goes on with the one before it, however far in it stands. */
  readonly goesOn: (row: string) => boolean;
}

export interface Mended {
  readonly text: string;
  /** How many lines had too few ends or too many. */
  readonly lost: number;
}

interface Block {
  readonly end: string;
  /** How far the line that starts it stands from the left. */
  readonly indent: number;
}

const indentOf = (row: string): number => row.length - row.trimStart().length;

/** Ends every block where the indentation says so, and nowhere else. */
export function mend(text: string, { marksIn, between, goesOn }: Blocks): Mended {
  const open: Block[] = [];
  const rows: string[] = [];
  let [lost, line] = [0, 0];

  /** Ends every block whose first line stands at least so far from the left. */
  const end = (least: number, behind: string): void => {
    const first = open.findIndex(({ indent }) => indent >= least);
    if (first >= 0) {
      const over = open.splice(first).reverse();
      rows.push(over.map((block) => block.end).join("") + behind);
      lost += new Set(over.map(({ indent }) => indent)).size;
    }
  };

  /** Remembers what a line starts, and takes the ends out of it that end nothing. */
  const take = (row: string, marks: readonly Mark[], startsWithEnd: boolean): string => {
    let [left, from, last, isFirst] = ["", 0, 0, startsWithEnd];
    for (const { at, text: mark, end: ending } of marks) {
      isFirst &&= ending === undefined && row.slice(last, at).trim() === "";
      last = at + mark.length;
      const block = open.at(-1);
      if (ending !== undefined) {
        open.push({ end: ending, indent: line });
      } else if (block?.end === mark && (!isFirst || block.indent === line)) {
        open.pop();
      } else {
        left += row.slice(from, at);
        from = last;
      }
    }
    lost += from > 0 ? 1 : 0;
    return left + row.slice(from);
  };

  for (const row of text.split("\n").filter((one) => one.trim() !== "")) {
    line = goesOn(row) ? line : indentOf(row);
    const marks = marksIn(row);
    const [first] = marks;
    const startsWithEnd =
      first !== undefined && first.end === undefined && first.at === indentOf(row);
    // An end stands below the line that starts its block, and everything else further in.
    end(startsWithEnd ? line + 1 : line, startsWithEnd ? "" : between(line));
    const left = take(row, marks, startsWithEnd);
    if (/[^\s,;]/.test(left)) {
      rows.push(left);
    }
  }
  end(0, "");
  return { text: rows.join("\n"), lost };
}
