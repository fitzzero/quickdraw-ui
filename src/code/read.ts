// Reads a drawing file. TypeScript's own parser takes it apart, and only our own words run:
// whatever else stands in the file never does.
import type * as TypeScript from "typescript";
import { seek } from "#bones/address";
import { Hints } from "#bones/hints";
import { IS_SMALL, isSmall } from "#bones/names";
import { inOrder, type Lost, type Written } from "#bones/resolve";
import type { ReadLines, WrongLine } from "#bones/text";
import { TAKES } from "#bones/takes";
import { type Arrow, type Box, PLACES, type Tree } from "#bones/tree";
import { nearestOf } from "#bones/words";
import * as words from "#draw/draw";

type Ts = typeof TypeScript;
type Node = TypeScript.Node;
type Expression = TypeScript.Expression;
type Chain = words.Chain;
type Act = (...values: unknown[]) => unknown;

/** Says that a word means nothing here, and which known word of typed code is nearest. */
function unknownWord(word: string, known: readonly string[]): string {
  const guess = nearestOf(word, known);
  return `I don't know "${word}"${guess === undefined ? "" : `, did you mean "${guess}"?`}`;
}

const WHOLE = "a drawing file holds nothing but its imports and export default drawing({ ... })";
/** What a chain can start with, and what can follow. */
const { drawing: _drawing, onLine: _onLine, SAID: _said, ...typed } = words;
const START = typed as unknown as Readonly<Record<string, Chain>> & { readonly box: Chain };
const FOLLOW = Object.assign(
  Object.create(null) as Record<string, PropertyDescriptor>,
  Object.getOwnPropertyDescriptors(Object.getPrototypeOf(START.box) as object),
) as Readonly<Record<string, PropertyDescriptor>>;
const FOLLOW_WORDS = Object.keys(FOLLOW);

/** Placeholder when a start word is unknown, so its brackets don't raise a second mistake. */
const UNKNOWN_START = Symbol("unknownStart");
type MaybeUnknown = Chain & { readonly [UNKNOWN_START]?: true };

function unknownStart(): MaybeUnknown {
  const textStart = words.text as unknown as Chain;
  const columnStart = words.column as unknown as Chain;
  const placeholder = Object.assign(
    ((what: string | Record<string, Chain>) =>
      typeof what === "string" ? textStart(what) : columnStart(what)) as Chain,
    { [words.SAID]: START.box[words.SAID], [UNKNOWN_START]: true as const },
  );
  Object.setPrototypeOf(placeholder, Object.getPrototypeOf(START.box) as object);
  return placeholder;
}

interface Spec {
  readonly min: number;
  readonly checks: readonly ((value: unknown) => boolean)[];
}

/** What has to stand in the brackets. The compiler knows it too, but a reader also gets files that nobody has compiled. */
const NUMBER = (value: unknown): boolean => typeof value === "number";
const WORDS = (value: unknown): boolean => typeof value === "string";
const SIDE = (value: unknown): boolean => value === "left" || value === "right";
const PLACE = (value: unknown): boolean => PLACES.some((place) => place === value);
const TYPED = (value: unknown): boolean => TAKES.some((takes) => takes === value);
const VALUES: Readonly<Record<string, Spec>> = Object.assign(Object.create(null), {
  wide: { min: 1, checks: [NUMBER] },
  high: { min: 1, checks: [NUMBER] },
  lines: { min: 1, checks: [NUMBER] },
  linesUpTo: { min: 1, checks: [NUMBER] },
  thick: { min: 1, checks: [NUMBER] },
  over: { min: 1, checks: [WORDS] },
  for: { min: 1, checks: [WORDS] },
  takes: { min: 1, checks: [TYPED] },
  at: { min: 1, checks: [PLACE] },
  onlyIn: { min: 1, checks: [WORDS] },
  as: { min: 1, checks: [WORDS] },
  turned: { min: 2, checks: [NUMBER, SIDE] },
  to: { min: 1, checks: [WORDS, WORDS] },
  ...Object.fromEntries(
    ["behind", "inFrontOf", "rightOf", "leftOf", "above", "below"].map((word) => [
      word,
      { min: 1, checks: [WORDS, NUMBER] } satisfies Spec,
    ]),
  ),
}) as Readonly<Record<string, Spec>>;

class Reader {
  readonly wrong: WrongLine[] = [];
  readonly file: TypeScript.SourceFile;

  private readonly ts: Ts;
  private readonly length: number;

  constructor(ts: Ts, code: string) {
    this.ts = ts;
    this.length = code.length;
    this.file = ts.createSourceFile(
      "drawing.ts",
      code,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS,
    );
  }

  lineAt(at: number): number {
    const clamped = Math.max(0, Math.min(at, this.length));
    return this.file.getLineAndCharacterOfPosition(clamped).line + 1;
  }

  private line(node: Node): number {
    return this.lineAt(node.getStart(this.file));
  }

  /** Notes a mistake and goes on. */
  fail(node: Node, what: string): void {
    this.wrong.push({ line: this.line(node), what });
  }

  private value(node: Expression): string | number | undefined {
    const { ts } = this;
    if (ts.isStringLiteralLike(node)) {
      return node.text;
    }
    if (ts.isNumericLiteral(node)) {
      return Number(node.text);
    }
    if (
      ts.isPrefixUnaryExpression(node) &&
      node.operator === ts.SyntaxKind.MinusToken &&
      ts.isNumericLiteral(node.operand)
    ) {
      return -Number(node.operand.text);
    }
    this.fail(node, "only words in quotes and numbers can stand here");
    return undefined;
  }

  /** Runs a word on a chain. When it can't, the chain stays as it was. */
  private run(node: Node, from: Chain, act: () => unknown): Chain {
    const next = act() as Chain;
    const [why] = next[words.SAID].wrong;
    if (why === undefined) {
      return next;
    }
    this.fail(node, why);
    return from;
  }

  /** After its boxes, a box takes no more words. */
  private checkOpen(node: Expression): void {
    const { ts } = this;
    if (
      ts.isCallExpression(node) &&
      node.arguments[0] &&
      ts.isObjectLiteralExpression(node.arguments[0])
    ) {
      this.fail(node, "what is known about a box stands before its boxes: box.rest({ ... })");
    }
  }

  private readSame(node: TypeScript.CallExpression): Chain {
    const [first, ...extra] = node.arguments;
    for (const one of extra) {
      this.fail(one, 'same takes one address in quotes, like same("Home.Sidebar")');
    }
    if (!first) {
      this.fail(node, 'same needs the address of a part in brackets, like same("Home.Sidebar")');
      return START.box;
    }
    const part = this.value(first);
    if (part === undefined) {
      return START.box;
    }
    if (typeof part !== "string") {
      this.fail(first, 'same needs an address in quotes, like same("Home.Sidebar")');
      return START.box;
    }
    return words.same(part) as unknown as Chain;
  }

  private readIdentifier(node: TypeScript.Identifier): Chain {
    if (node.text === "same") {
      this.fail(node, 'same needs the address of a part in brackets, like same("Home.Sidebar")');
      return unknownStart();
    }
    const start = Object.hasOwn(START, node.text) ? START[node.text] : undefined;
    if (!start) {
      this.fail(node, unknownWord(node.text, Object.keys(START)));
      return unknownStart();
    }
    return start;
  }

  private readAccess(node: TypeScript.PropertyAccessExpression): Chain {
    const from = this.chain(node.expression);
    this.checkOpen(node.expression);
    const word = Object.hasOwn(FOLLOW, node.name.text) ? FOLLOW[node.name.text] : undefined;
    if (!word) {
      this.fail(node.name, unknownWord(node.name.text, FOLLOW_WORDS));
      return from;
    }
    if (!word.get) {
      this.fail(node.name, `"${node.name.text}" needs a value in brackets`);
      return from;
    }
    return this.run(node.name, from, () => word.get?.call(from));
  }

  private readStatesCall(
    node: TypeScript.CallExpression,
    from: Chain,
    act: Act,
    given: TypeScript.NodeArray<Expression>,
  ): Chain {
    const [first, ...extra] = given;
    for (const one of extra) {
      this.fail(one, "states takes one object of states");
    }
    if (!first) {
      this.fail(node, "states needs an object of states in brackets");
      return from;
    }
    const states = this.each(first, (state) => this.boxes(state));
    return this.run(node, from, () => act.call(from, states));
  }

  private readMethodCall(
    node: TypeScript.CallExpression,
    callee: TypeScript.PropertyAccessExpression,
    act: Act,
  ): Chain {
    const from = this.chain(callee.expression);
    this.checkOpen(callee.expression);
    const name = callee.name.text;
    const given = node.arguments;
    if (name === "states") {
      return this.readStatesCall(node, from, act, given);
    }
    const values = given.map((one) => this.value(one));
    if (values.includes(undefined)) {
      return from;
    }
    const spec = Object.hasOwn(VALUES, name) ? VALUES[name] : undefined;
    const bad = spec ? values.findIndex((one, at) => spec.checks[at]?.(one) !== true) : -1;
    if (bad !== -1 || (spec && values.length < spec.min)) {
      const culprit = bad === -1 ? undefined : given[bad];
      const said = culprit?.getText(this.file) ?? (values.length === 0 ? "nothing" : "too few");
      this.fail(culprit ?? node, `${name} can't take ${said}`);
      return from;
    }
    return this.run(node, from, () => act.apply(from, values));
  }

  private readValueCall(node: TypeScript.CallExpression): Chain {
    const { ts } = this;
    const from = this.chain(node.expression);
    const [first, ...extra] = node.arguments;
    const isChoiceWords =
      from[words.SAID].facts.kind === "choice" &&
      Boolean(first && !ts.isObjectLiteralExpression(first)) &&
      extra.length > 0;
    if (isChoiceWords) {
      const options = node.arguments.map((arg) => {
        if (ts.isObjectLiteralExpression(arg)) {
          this.fail(arg, "only words in quotes can stand here");
          return undefined;
        }
        const one = this.value(arg);
        if (typeof one === "number") {
          this.fail(arg, "in these brackets stand words in quotes");
          return undefined;
        }
        return one;
      });
      return options.includes(undefined)
        ? from
        : this.run(node, from, () => (from as unknown as Act)(...options));
    }
    for (const one of extra) {
      this.fail(one, "only one thing stands in these brackets");
    }
    const inside =
      first && ts.isObjectLiteralExpression(first) ? this.boxes(first) : first && this.value(first);
    if (!first || typeof inside === "number") {
      this.fail(first ?? node, "in these brackets stand words in quotes, or boxes in { ... }");
      return from;
    }
    return inside === undefined
      ? from
      : this.run(node, from, () => (from as unknown as Act)(inside));
  }

  /** Runs a chain with our own words. */
  private chain(node: Expression): Chain {
    const { ts } = this;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "same"
    ) {
      return this.readSame(node);
    }
    if (ts.isIdentifier(node)) {
      return this.readIdentifier(node);
    }
    if (ts.isPropertyAccessExpression(node)) {
      return this.readAccess(node);
    }
    if (!ts.isCallExpression(node)) {
      this.fail(node, "a box is a word and what is known about it, like box.rest");
      return START.box;
    }
    const { expression: callee } = node;
    const descriptor =
      ts.isPropertyAccessExpression(callee) && Object.hasOwn(FOLLOW, callee.name.text)
        ? FOLLOW[callee.name.text]
        : undefined;
    if (ts.isPropertyAccessExpression(callee) && typeof descriptor?.value === "function") {
      return this.readMethodCall(node, callee, descriptor.value as Act);
    }
    return this.readValueCall(node);
  }

  private each<T>(
    node: Expression,
    act: (value: Expression, property: TypeScript.PropertyAssignment) => T,
  ): Record<string, T> {
    const { ts } = this;
    const found = Object.create(null) as Record<string, T>;
    if (!ts.isObjectLiteralExpression(node)) {
      this.fail(node, "boxes stand in { ... }, each behind its name");
      return found;
    }
    for (const property of node.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        !(
          ts.isIdentifier(property.name) ||
          ts.isStringLiteralLike(property.name) ||
          ts.isNumericLiteral(property.name)
        )
      ) {
        this.fail(property, "a box stands behind its name and a colon");
        continue;
      }
      const name = property.name.text;
      const value = act(property.initializer, property);
      if (Object.hasOwn(found, name)) {
        this.fail(property, `"${name}" is already there, give one of them another name`);
      } else {
        found[name] = value;
      }
    }
    return found;
  }

  boxes(node: Expression): Record<string, Chain> {
    return this.each(node, (value, property) => {
      const { text: name } = property.name as TypeScript.Identifier;
      if (isSmall(name)) {
        this.fail(property, `${name}: ${IS_SMALL}`);
      }
      return words.onLine(this.chain(value), this.line(property));
    });
  }

  /** What stands in `export default drawing({ ... })`. */
  whole(): Expression | undefined {
    const { ts, file } = this;
    const statements = file.statements.filter((one) => !ts.isImportDeclaration(one));
    const isDrawingExport = (one: TypeScript.Statement): one is TypeScript.ExportAssignment =>
      ts.isExportAssignment(one) &&
      !one.isExportEquals &&
      ts.isCallExpression(one.expression) &&
      ts.isIdentifier(one.expression.expression) &&
      one.expression.expression.text === "drawing" &&
      one.expression.arguments[0] !== undefined;

    const chosen = statements.find(isDrawingExport);
    if (!chosen) {
      if (statements.length === 0) {
        this.fail(file, WHOLE);
      } else {
        for (const one of statements) {
          this.fail(one, WHOLE);
        }
      }
      return undefined;
    }
    for (const one of statements) {
      if (one !== chosen) {
        this.fail(one, WHOLE);
      }
    }
    const call = chosen.expression as TypeScript.CallExpression;
    for (const extra of call.arguments.slice(1)) {
      this.fail(extra, WHOLE);
    }
    return call.arguments[0];
  }
}

/** `ts` is the caller's own TypeScript, 5 or 6, so this package needs none. */
export function readCode(ts: Ts, code: string): ReadLines {
  const { version, createSourceFile } = ts as Partial<Ts>;
  if (!createSourceFile) {
    throw new Error(
      `readCode needs the parser of TypeScript 5 or 6, and ${version} has none for JavaScript: npm install typescript@6`,
    );
  }
  const reader = new Reader(ts, code);
  const { parseDiagnostics = [] } = reader.file as unknown as {
    parseDiagnostics?: readonly TypeScript.Diagnostic[];
  };
  for (const { start = 0, messageText } of parseDiagnostics) {
    reader.wrong.push({
      line: reader.lineAt(start),
      what: ts.flattenDiagnosticMessageText(messageText, " "),
    });
  }
  remarks(ts, code, (at) => {
    reader.wrong.push({
      line: reader.lineAt(at),
      what: "a remark would be gone as soon as a tool writes this file",
    });
  });
  const inside = reader.whole();
  const lines = new Map<Box | Arrow, number>();
  const raw = treeWithLines(inside ? reader.boxes(inside) : {}, lines);
  const lineOf = (of: Box | Arrow): number => lines.get(of) ?? 1;
  const tell = ({ what, of }: Lost): void => {
    if (what !== IS_SMALL) {
      reader.wrong.push({ line: lineOf(of), what });
    }
  };
  const [hints, written]: [Hints, Written] = [new Hints(), new Map()];
  const tree = inOrder(raw, tell, seek, false, written);
  hints.from(written, lineOf);
  return { tree, wrong: [...reader.wrong, ...hints.in(tree)].sort((a, b) => a.line - b.line) };
}

function treeWithLines(
  boxes: Readonly<Record<string, Chain>>,
  lines: Map<Box | Arrow, number>,
): Tree {
  const arrows: Arrow[] = [];
  const read = (inside: Readonly<Record<string, Chain>>, before: string): readonly Box[] =>
    Object.entries(inside).map(([name, one]) => {
      const { facts, to, inside: own, line = 0 } = one[words.SAID];
      const path = before + name;
      const mine = to.map((arrow) => ({ from: path, ...arrow }));
      arrows.push(...mine);
      const built: Box = { name, ...facts, inside: read(own, `${path}.`) };
      for (const part of [built, ...mine]) {
        lines.set(part, line);
      }
      return built;
    });
  return { boxes: read(boxes, ""), arrows };
}

function remarks(ts: Ts, code: string, found: (at: number) => void): void {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ts.LanguageVariant.Standard,
    code,
  );
  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      found(scanner.getTokenStart());
    }
  }
}
