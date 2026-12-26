// Reads the drawing as typed code. TypeScript's own parser takes the text apart, and what
// stands in it is only looked at: an answer never runs.
import { createRequire } from "node:module";
import type * as TypeScript from "typescript";
import { type Arrow, type Box, type Drawing, type Facts, settle, spots, Wrong } from "./tree";
import { BESIDE, STARTS } from "./typed";
import { checkName, PLACES, take, unknown } from "./words";

/** Facts that are a word alone. */
const FLAGS: ReadonlyMap<string, Facts> = new Map<string, Facts>([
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
/** Facts with a name or an address. */
const NAMES: ReadonlyMap<string, "over" | "state"> = new Map([
  ["over", "over"],
  ["onlyIn", "state"],
]);

/** Every word that a chain can start with, and every one it can go on with. */
const FIRST = ["row", "column", "same", ...STARTS.keys()];
const LATER = [
  ...["row", "column", ...FLAGS.keys(), ...SIZES.keys(), ...NAMES.keys(), ...BESIDE.keys()],
  ...["at", "turned", "to", "states"],
];
/** The words that take two values. All others take one, or have no brackets. */
const TWO = new Set(["turned", "to", ...BESIDE.keys()]);
export const KNOWN = [...FIRST, ...LATER];

type Node = TypeScript.Node;
type Expression = TypeScript.Expression;

/** One word of a chain and what stands in its brackets. A bracket behind a bracket has no word. */
interface Link {
  readonly word: string;
  readonly node: Node;
  /** Missing without brackets. */
  readonly values?: readonly Expression[];
}

let loaded: typeof TypeScript | undefined;
/** The parser is only there after an install. Who only asks the readers doesn't need one. */
function typescript(): typeof TypeScript {
  loaded ??= createRequire(import.meta.url)("typescript") as typeof TypeScript;
  return loaded;
}

export class Parser {
  readonly drawing: Drawing = { title: "", boxes: [], arrows: [] };
  readonly where = new Map<Box | Arrow, number>();
  /** The boxes that said something nobody can read. */
  readonly spoiled = new Set<Box>();
  lost = 0;
  /** The boxes that say `column`. The tree has no word for it: it's what a box does anyway. */
  private readonly columns = new Set<Box>();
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

  /** Where the text is no code. The parser reads on after a mistake. */
  get mistakes(): readonly TypeScript.DiagnosticWithLocation[] {
    const { parseDiagnostics } = this.file as unknown as {
      parseDiagnostics: readonly TypeScript.DiagnosticWithLocation[];
    };
    return parseDiagnostics;
  }

  private checkCode(): void {
    const [first] = this.mistakes;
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
      return [{ word: node.text, node }];
    }
    if (ts.isPropertyAccessExpression(node)) {
      return [...this.chain(node.expression), { word: node.name.text, node: node.name }];
    }
    if (ts.isCallExpression(node)) {
      const links = this.chain(node.expression);
      const last = links.at(-1);
      const [value] = node.arguments;
      const holds = value !== undefined && ts.isObjectLiteralExpression(this.bare(value));
      // `high(56)` gives its number to `high`, and `high(56)({ ... })` holds boxes.
      if (last && !last.values && !(holds && last.word !== "states")) {
        return [...links.slice(0, -1), { ...last, values: [...node.arguments] }];
      }
      return [...links, { word: "", node, values: [...node.arguments] }];
    }
    throw new Wrong(this.line(node), "a box is a word and what is known about it, like box.rest");
  }

  private text(link: Link, at: number): string {
    const value = link.values?.[at] && this.bare(link.values[at]);
    if (!value || !this.ts.isStringLiteralLike(value)) {
      throw new Error(`${link.word} wants words in quotes`);
    }
    return value.text;
  }

  private number(link: Link, at: number): number {
    const value = link.values?.[at] && this.bare(link.values[at]);
    if (!value || !this.ts.isNumericLiteral(value)) {
      throw new Error(`${link.word} wants a number`);
    }
    return Number(value.text);
  }

  /** What the start of a chain says. */
  private startFact(box: Box, link: Link): Facts {
    const { word, values } = link;
    if (word === "same") {
      return { same: this.text(link, 0) };
    }
    if (word !== "row" && word !== "column" && !STARTS.has(word)) {
      throw unknown(word, FIRST);
    }
    const kind = STARTS.get(word);
    if (kind !== undefined) {
      if (values && values.length > 1) {
        throw new Error(`${word} has a value too many in its brackets`);
      }
      return { kind, ...(values ? { words: this.text(link, 0) } : {}) };
    }
    if (values) {
      throw new Error(`${word} shows no words, that takes a kind: text("..."), button("...")`);
    }
    if (word === "column") {
      this.columns.add(box);
    }
    return word === "row" ? { row: true } : {};
  }

  /** What another word of it says. */
  private fact(link: Link): Facts {
    const { word, values } = link;
    const flag = FLAGS.get(word);
    if (flag) {
      if (values) {
        throw new Error(`${word} has no brackets`);
      }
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
      const by = values && values.length > 1 ? { by: this.number(link, 1) } : {};
      return { near: [{ side, to: this.text(link, 0), ...by }] };
    }
    return this.place(link);
  }

  private place(link: Link): Facts {
    const { word } = link;
    if (word !== "at" && word !== "turned") {
      throw unknown(word, LATER);
    }
    if (word === "turned") {
      const [degrees, side] = [this.number(link, 0), this.text(link, 1)];
      if (side !== "left" && side !== "right") {
        throw new Error(`turned wants "left" or "right" behind the number`);
      }
      return { turned: degrees * (side === "left" ? 1 : -1) };
    }
    const where = this.text(link, 0);
    if (!PLACES.some((place) => place === where)) {
      throw unknown(where, PLACES);
    }
    return { at: where };
  }

  /** Which way the boxes inside go is said once, and a screen has a way of its own. */
  private takeWay(box: Box, { word, values }: Link): void {
    if (values) {
      throw new Error(`${word} has no brackets for that`);
    }
    if (box.row || this.columns.has(box)) {
      throw new Error(`${word} doesn't go with what this line says before it`);
    }
    if (word === "column" && box.kind === "screen") {
      throw new Error("a screen goes from top to bottom without a word for it");
    }
    if (word === "column") {
      this.columns.add(box);
    } else {
      box.row = true;
    }
  }

  /** Whether a box may hold others: a row, a column or a screen. */
  private checkHolder(box: Box, node: Node): void {
    this.try(node, box, () => {
      if (!box.row && !this.columns.has(box) && box.kind !== "screen") {
        throw new Error("a box that holds others is a row or a column");
      }
    });
  }

  private takeArrow(box: Box, link: Link): void {
    const does = link.values && link.values.length > 1 ? this.text(link, 1) : "";
    const arrow: Arrow = { from: "", to: this.text(link, 0), does };
    this.drawing.arrows.push(arrow);
    this.starts.set(arrow, box);
    this.where.set(arrow, this.line(link.node));
  }

  /** Reads the boxes inside, all at once or by the state they are there in. */
  private takeBoxes(box: Box, { word, node, values }: Link): void {
    const [value] = values ?? [];
    if (!value) {
      throw new Error("a box that holds others has them in its brackets: column({ ... })");
    }
    this.checkHolder(box, node);
    const kids = (box.kids ??= []);
    if (word === "") {
      this.boxes(value, kids);
      return;
    }
    this.each(value, (state, inside) => {
      checkName(state);
      this.boxes(inside, kids, state);
    });
  }

  /** Reads one word into its box. */
  private take(box: Box, link: Link): void {
    const { word, values = [] } = link;
    if (box.kids) {
      throw new Error("what is known about a box stands before the boxes inside");
    }
    if (values.length > (TWO.has(word) ? 2 : 1)) {
      throw new Error(`${word || "a box"} has a value too many in its brackets`);
    }
    if (word === "row" || word === "column") {
      this.takeWay(box, link);
    } else if (word === "to") {
      this.takeArrow(box, link);
    } else if (word === "" || word === "states") {
      this.takeBoxes(box, link);
    } else {
      take(box, this.fact(link), word);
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
        take(box, this.startFact(box, start), start.word);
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
