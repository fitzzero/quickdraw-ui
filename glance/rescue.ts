// Reads as much of an answer in typed code as can be read. The compiler would name a mistake and
// get another try. Here a slip costs what it costs in the other forms: one line, not everything.
import { type Said, said } from "./compare";
import { type Blocks, type Mark, mend } from "./mend";
import { Parser } from "./parse";
import { type Arrow, type Box, type Drawing, settle, spots, Wrong } from "./tree";
import { SPOILED } from "./words";

interface Code {
  readonly code: string;
  /** How many lines are lost, or had to be put right. */
  readonly lost: number;
}

const says = (row: string): boolean => row.trim() !== "";
/** The first line of the code, whatever stands before it. */
const FIRST = /^\s*(?:(?:import|export|const)\b|drawing\s*\()/;
/** A line that ends something, holds a box, or goes on with one. */
const INSIDE = /^(?:[\s})\];,]+|\s+(?:"[^"]*"|\w+): .*[,{(]|\s+\..*[,{(])$/;

/** The code in an answer, without what somebody says around it. */
function codeIn(text: string): Code {
  const rows = text.split("\n");
  const first = Math.max(
    0,
    rows.findIndex((row) => FIRST.test(row)),
  );
  const end = rows.map((row) => says(row) && INSIDE.test(row)).lastIndexOf(true);
  const last = end > first ? end : rows.length - 1;
  const inside = rows.slice(first, last + 1);
  const lost = [...rows.slice(0, first), ...rows.slice(last + 1)].filter(says).length;
  if (inside.some((row) => /^\s*(?:export|const)\b/.test(row))) {
    return { code: inside.join("\n"), lost };
  }
  // Without the line that holds everything, everything behind it would be lost.
  const start = inside.findIndex((row) => says(row) && !/^\s*(?:import\b|\w+,$|\} from)/.test(row));
  const [imports, boxes] = [inside.slice(0, start), inside.slice(start)];
  const isNamed = boxes[0]?.trimStart().startsWith("drawing") === true;
  const whole = isNamed
    ? [`export default ${boxes[0]?.trimStart()}`, ...boxes.slice(1)]
    : ["export default drawing({", ...boxes];
  return { code: [...imports, ...whole].join("\n"), lost: lost + 1 };
}

const ENDS: ReadonlyMap<string, string> = new Map([
  ["(", ")"],
  ["{", "}"],
  ["[", "]"],
]);
/** A text in quotes, a remark, or a bracket. */
const TOKEN = /"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`[^`]*`?|\/\/.*|[({[\]})]/g;

const BRACKETS: Blocks = {
  marksIn: (row) =>
    [...row.matchAll(TOKEN)].flatMap(({ 0: text, index }): Mark[] => {
      const end = ENDS.get(text);
      if (end !== undefined) {
        return [{ at: index, text, end }];
      }
      return [...ENDS.values()].includes(text) ? [{ at: index, text }] : [];
    }),
  between: (indent) => (indent === 0 ? ";" : ","),
  // A chain over several lines. Only its states have their boxes further in.
  goesOn: (row) => /^\s*\./.test(row) && !/\.states\(\{\s*$/.test(row),
};

/** Puts the brackets of a text right: `box{` in place of `box({` first, then the ends. */
function mendCode(text: string): Code {
  let halves = 0;
  const code = text.replace(/^(?!\s*import\b)(.*[\w)])\s*\{\s*$/gm, (_, box: string) => {
    halves += 1;
    return `${box}({`;
  });
  const mended = mend(code, BRACKETS);
  return { code: mended.text, lost: halves + mended.lost };
}

/** Takes the text as it is, or put right when TypeScript finds fewer mistakes in it then. */
function parserFor(code: string): { parser: Parser; lost: number } {
  const plain = new Parser(code, true);
  if (plain.mistakes.length === 0) {
    return { parser: plain, lost: 0 };
  }
  const mended = mendCode(code);
  const parser = new Parser(mended.code, true);
  return parser.mistakes.length < plain.mistakes.length
    ? { parser, lost: mended.lost }
    : { parser: plain, lost: 0 };
}

const parts = (drawing: Drawing): (Box | Arrow)[] => [
  ...spots(drawing).map(({ box }) => box),
  ...drawing.arrows,
];

/** Settles a drawing, and leaves out what stands in the way: first a fact, then the box. */
function settleMost(drawing: Drawing, lost: number): { drawing: Drawing; lost: number } {
  const copy = structuredClone(drawing);
  // Every part gets its own number, so an error says which one it's about.
  const numbers = new Map(parts(copy).map((part, index) => [part, index]));
  try {
    return { drawing: settle(copy, numbers), lost };
  } catch (error) {
    const part = error instanceof Wrong ? parts(drawing)[error.line] : undefined;
    if (!part) {
      throw error;
    }
    if ("does" in part) {
      drawing.arrows.splice(drawing.arrows.indexOf(part), 1);
      return settleMost(drawing, lost + 1);
    }
    if (part.turned !== SPOILED) {
      for (const pointing of ["over", "same", "near"] as const) {
        delete part[pointing];
      }
      part.turned = SPOILED;
      return settleMost(drawing, lost);
    }
    const spot = spots(drawing).find(({ box }) => box === part);
    spot?.list.splice(spot.index, 1);
    return settleMost(drawing, lost + 1);
  }
}

/** What an answer says. A box with a word that nobody knows is spoiled. */
export function readAnswer(text: string): Said {
  const { code, lost } = codeIn(text);
  const { parser, lost: mended } = parserFor(code);
  parser.read();
  for (const box of parser.spoiled) {
    box.turned = SPOILED;
  }
  const { drawing, lost: all } = settleMost(parser.drawing, lost + mended + parser.lost);
  return said(drawing, all);
}
