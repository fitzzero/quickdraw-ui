// Reads the drawing as typed code. TypeScript's own parser takes the text apart, and what
// stands in it is only looked at: an answer never runs.
import { createRequire } from "node:module";
import type * as TypeScript from "typescript";
import { type Said, said } from "./compare";
import { type Arrow, type Box, type Drawing, type Facts, settle, spots, Wrong } from "./tree";
import { BESIDE, STARTS } from "./typed";
import { checkName, PLACES, SPOILED, take, unknown } from "./words";

/** Facts that are a word alone. */
const FLAGS: ReadonlyMap<string, Facts> = new Map<string, Facts>([
  ["row", { row: true }],
  ["rest", { rest: true }],
  ["many", { many: true }],
  ["scrolls", { scrolls: true }],
]);
/** Facts with a number. */
const SIZES: ReadonlyMap<string, "w" | "h" | "thick"> = new Map([
  ["wide", "w"],
  ["high", "h"],
  ["thick", "thick"],
]);
/** Facts with words, a name or an address. */
const NAMES: ReadonlyMap<string, "words" | "over" | "state"> = new Map([
  ["says", "words"],
  ["over", "over"],
  ["onlyIn", "state"],
]);

/** Every word that a chain can start or go on with. */
export const KNOWN = [
  ...["row", "same", ...STARTS.keys()],
  ...[...FLAGS.keys(), ...SIZES.keys(), ...NAMES.keys(), ...BESIDE.keys()],
  ...["at", "turned", "to", "states"],
];

type Node = TypeScript.Node;
type Expression = TypeScript.Expression;

/** One word of a chain and what stands in its brackets. A bracket behind a bracket has no word. */
interface Link {
  readonly word: string;
  readonly node: Node;
  readonly values: readonly Expression[];
}

let loaded: typeof TypeScript | undefined;
/** The parser is only there after an install. Who only asks the readers doesn't need one. */
function typescript(): typeof TypeScript {
  loaded ??= createRequire(import.meta.url)("typescript") as typeof TypeScript;
  return loaded;
}

class Parser {
  readonly drawing: Drawing = { title: "", boxes: [], arrows: [] };
  readonly where = new Map<Box | Arrow, number>();
  /** The boxes that said something nobody can read. */
  readonly spoiled = new Set<Box>();
  lost = 0;
  private readonly ts = typescript();
  private readonly file: TypeScript.SourceFile;
  private readonly starts = new Map<Arrow, Box>();

  constructor(
    text: string,
    /** Whether to go on after a mistake. */
    private readonly goOn: boolean,
  ) {
    const { createSourceFile, ScriptKind, ScriptTarget } = this.ts;
    this.file = createSourceFile("drawing.ts", text, ScriptTarget.Latest, true, ScriptKind.TS);
  }

  private line(node: Node): number {
    return this.file.getLineAndCharacterOfPosition(node.getStart(this.file)).line + 1;
  }

  /** Runs `act`. When that fails, the error names the line, or the box is marked as spoiled. */
  private try(node: Node, box: Box | undefined, act: () => void): void {
    try {
      act();
    } catch (error) {
      if (!this.goOn) {
        const why = error instanceof Error ? error.message : String(error);
        throw error instanceof Wrong ? error : new Wrong(this.line(node), why);
      }
      if (box) {
        this.spoiled.add(box);
      } else {
        this.lost += 1;
      }
    }
  }

  /** Whether the text is code at all. The parser reads on after a mistake, and lists them here. */
  private checkCode(): void {
    const { parseDiagnostics: found } = this.file as unknown as {
      parseDiagnostics: readonly TypeScript.DiagnosticWithLocation[];
    };
    const [first] = found;
    if (first && !this.goOn) {
      const { line } = this.file.getLineAndCharacterOfPosition(first.start);
      throw new Wrong(line + 1, this.ts.flattenDiagnosticMessageText(first.messageText, " "));
    }
  }

  /** What stands inside round brackets, or before `as` and `satisfies`. */
  private bare(node: Expression): Expression {
    const { ts } = this;
    const wrapped =
      ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isSatisfiesExpression(node);
    return wrapped ? this.bare(node.expression) : node;
  }

  /** The words of a chain in their order. */
  private chain(raw: Expression): Link[] {
    const { ts } = this;
    const node = this.bare(raw);
    if (ts.isIdentifier(node)) {
      return [{ word: node.text, node, values: [] }];
    }
    if (ts.isPropertyAccessExpression(node)) {
      return [
        ...this.chain(node.expression),
        { word: node.name.text, node: node.name, values: [] },
      ];
    }
    if (ts.isCallExpression(node)) {
      const links = this.chain(node.expression);
      const last = links.at(-1);
      const [value] = node.arguments;
      const holds = value !== undefined && ts.isObjectLiteralExpression(this.bare(value));
      // `high(56)` gives its number to `high`, and `high(56)({ ... })` holds boxes.
      if (last && !(holds && last.word !== "states")) {
        return [...links.slice(0, -1), { ...last, values: [...node.arguments] }];
      }
      return [...links, { word: "", node, values: [...node.arguments] }];
    }
    throw new Wrong(this.line(node), "a box is a word and what is known about it, like box.rest");
  }

  private text(link: Link, at: number): string {
    const value = link.values[at] && this.bare(link.values[at]);
    if (!value || !this.ts.isStringLiteralLike(value)) {
      throw new Error(`${link.word} wants words in quotes`);
    }
    return value.text;
  }

  private number(link: Link, at: number): number {
    const value = link.values[at] && this.bare(link.values[at]);
    if (!value || !this.ts.isNumericLiteral(value)) {
      throw new Error(`${link.word} wants a number`);
    }
    return Number(value.text);
  }

  /** What the start of a chain says. */
  private startFact(link: Link): Facts {
    if (link.word === "row") {
      return { row: true };
    }
    if (link.word === "same") {
      return { same: this.text(link, 0) };
    }
    if (!STARTS.has(link.word)) {
      throw unknown(link.word, KNOWN.slice(0, STARTS.size + 2));
    }
    const kind = STARTS.get(link.word);
    return kind === undefined ? {} : { kind };
  }

  /** What another word of it says. */
  private fact(link: Link): Facts {
    const { word, values } = link;
    const flag = FLAGS.get(word);
    if (flag && values.length === 0) {
      return flag;
    }
    const [size, name, side] = [SIZES.get(word), NAMES.get(word), BESIDE.get(word)];
    if (size) {
      return { [size]: this.number(link, 0) };
    }
    if (name) {
      const words = this.text(link, 0);
      if (name === "state") {
        checkName(words);
      }
      return { [name]: words };
    }
    if (side) {
      const by = values.length > 1 ? { by: this.number(link, 1) } : {};
      return { near: [{ side, to: this.text(link, 0), ...by }] };
    }
    return this.place(link);
  }

  private place(link: Link): Facts {
    const { word } = link;
    if (word !== "at" && word !== "turned") {
      throw unknown(word, KNOWN.slice(STARTS.size + 2));
    }
    const where = this.text(link, 0);
    if (word === "turned") {
      if (where !== "left" && where !== "right") {
        throw new Error(`turned wants "left" or "right"`);
      }
      return { turned: this.number(link, 1) * (where === "left" ? 1 : -1) };
    }
    if (!PLACES.some((place) => place === where)) {
      throw unknown(where, PLACES);
    }
    return { at: where };
  }

  /** Reads one word into its box. */
  private take(box: Box, link: Link): void {
    const [value] = link.values;
    if (link.word === "to") {
      const does = link.values.length > 1 ? this.text(link, 1) : "";
      const arrow: Arrow = { from: "", to: this.text(link, 0), does };
      this.drawing.arrows.push(arrow);
      this.starts.set(arrow, box);
      this.where.set(arrow, this.line(link.node));
    } else if (link.word === "" && value) {
      this.boxes(value, (box.kids ??= []));
    } else if (link.word === "states" && value) {
      const kids = (box.kids ??= []);
      this.each(value, (state, inside) => {
        checkName(state);
        this.boxes(inside, kids, state);
      });
    } else {
      const fact = this.fact(link);
      take(box, fact, link.word);
    }
  }

  /** Calls `act` with every name in an object and what stands behind it. */
  private each(raw: Expression, act: (name: string, value: Expression, node: Node) => void): void {
    const { ts } = this;
    const object = this.bare(raw);
    if (!ts.isObjectLiteralExpression(object)) {
      throw new Wrong(this.line(object), "boxes stand in { ... }, each behind its name");
    }
    for (const property of object.properties) {
      this.try(property, undefined, () => {
        if (!ts.isPropertyAssignment(property)) {
          throw new Error("a box stands behind its name and a colon");
        }
        const { name, initializer } = property;
        if (!ts.isIdentifier(name) && !ts.isStringLiteralLike(name) && !ts.isNumericLiteral(name)) {
          throw new Error("a name is a word, or stands in quotes");
        }
        act(name.text, initializer, property);
      });
    }
  }

  /** Reads the boxes of an object into a list. */
  private boxes(object: Expression, list: Box[], state?: string): void {
    this.each(object, (name, value, node) => {
      this.box(name, value, node, list, state);
    });
  }

  private box(name: string, value: Expression, node: Node, list: Box[], state?: string): void {
    checkName(name);
    const box: Box = { name, ...(state === undefined ? {} : { state }) };
    const [start, ...links] = this.chain(value);
    list.push(box);
    this.where.set(box, this.line(node));
    if (start) {
      this.try(start.node, box, () => {
        take(box, this.startFact(start), start.word);
      });
    }
    for (const link of links) {
      this.try(link.node, box, () => {
        this.take(box, link);
      });
    }
  }

  /** Reads `drawing({ ... })`, or an object with boxes. */
  private whole(raw: Expression): void {
    const node = this.bare(raw);
    const { ts } = this;
    const [value] = ts.isCallExpression(node) ? node.arguments : [node];
    if (!value) {
      throw new Error("a drawing holds boxes: drawing({ ... })");
    }
    this.boxes(value, this.drawing.boxes);
  }

  /** Reads the whole text. Boxes may also be constants, each with its own name. */
  read(): this {
    const { ts } = this;
    this.checkCode();
    for (const statement of this.file.statements) {
      if (ts.isImportDeclaration(statement)) {
        continue;
      }
      this.try(statement, undefined, () => {
        if (ts.isExportAssignment(statement)) {
          this.whole(statement.expression);
          return;
        }
        if (!ts.isVariableStatement(statement)) {
          throw new Error("a drawing is export default drawing({ ... })");
        }
        for (const { name, initializer } of statement.declarationList.declarations) {
          if (!ts.isIdentifier(name) || !initializer) {
            throw new Error("a box is a constant with a name");
          }
          const [first] = this.chain(initializer);
          if (first?.word === "drawing") {
            this.whole(initializer);
          } else {
            this.box(name.text, initializer, statement, this.drawing.boxes);
          }
        }
      });
    }
    const paths = new Map(spots(this.drawing).map((spot) => [spot.box, spot.path]));
    for (const [arrow, from] of this.starts) {
      arrow.from = paths.get(from) ?? from.name;
    }
    return this;
  }
}

/** Reads a text that has to be right. */
export function read(text: string): Drawing {
  const { drawing, where } = new Parser(text, false).read();
  return settle(drawing, where);
}

/** The code in an answer, without what somebody says around it. */
function codeIn(text: string): { code: string; lost: number } {
  const rows = text.split("\n");
  const says = (row: string): boolean => row.trim() !== "";
  const first = Math.max(
    0,
    rows.findIndex((row) => /^\s*(?:import|export|const)\b/.test(row)),
  );
  const ends = rows.map((row) => says(row) && /^[\s})\];,]+$/.test(row));
  const last = ends.lastIndexOf(true) > first ? ends.lastIndexOf(true) : rows.length - 1;
  const inside = rows.slice(first, last + 1);
  const lost = [...rows.slice(0, first), ...rows.slice(last + 1)].filter(says).length;
  if (inside.some((row) => /^\s*(?:export\b|const\b)/.test(row))) {
    return { code: inside.join("\n"), lost };
  }
  // Without the line that holds everything, everything behind it would be lost.
  const start = inside.findIndex((row) => says(row) && !/^\s*(?:import\b|\w+,$|\} from)/.test(row));
  const [imports, boxes] = [inside.slice(0, start), inside.slice(start)];
  return { code: [...imports, "export default drawing({", ...boxes].join("\n"), lost: lost + 1 };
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

/** Reads as much of an answer as can be read. A box with a word that nobody knows is spoiled. */
export function readMost(text: string): { drawing: Drawing; lost: number } {
  const { code, lost } = codeIn(text);
  const parser = new Parser(code, true).read();
  for (const box of parser.spoiled) {
    box.turned = SPOILED;
  }
  return settleMost(parser.drawing, lost + parser.lost);
}

/** What an answer says. */
export function readAnswer(text: string): Said {
  const { drawing, lost } = readMost(text);
  return said(drawing, lost);
}
