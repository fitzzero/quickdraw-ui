// All that a stored board or a stroke can say, read out of our own types, a line for each: which fields there are, and what
// can stand in them. A new word is a new line here, so nobody has to think of it.
import ts from "typescript";
import { Compiler } from "../compiler";

const ROOTS = `import type { Tree } from "#bones/tree";
import type { Sent, Start } from "#board/wire";
export interface Roots { readonly drawing: Tree; readonly start: Start; readonly sent: Sent }`;
/** Where a line leads when the same thing can stand in two places. */
const AS = " as ";

export function wordsOf(): readonly string[] {
  const compiler = new Compiler("src/board/only-in-this-script.ts");
  compiler.open(ROOTS);
  const program = compiler.editor.getProgram() as ts.Program;
  const checker = program.getTypeChecker();
  const file = program.getSourceFile(compiler.file) as ts.SourceFile;
  const roots = file.statements.find(ts.isInterfaceDeclaration) as ts.InterfaceDeclaration;
  const lines = new Set<string>();
  /** Where each of our types came first. A box says all that facts say, and a name. */
  const known = new Map<string, string>();

  const read = (type: ts.Type, path: string): void => {
    if (type.isUnion()) {
      type.types.forEach((one) => read(one, path));
    } else if (type.flags & ts.TypeFlags.Object) {
      open(type, path);
    } else if (!(type.flags & ts.TypeFlags.Undefined)) {
      lines.add(`${path}: ${checker.typeToString(type)}`);
    }
  };
  const open = (type: ts.Type, path: string): void => {
    const [each, any] = [type.getNumberIndexType(), type.getStringIndexType()];
    if (each ?? any) {
      read((each ?? any) as ts.Type, `${path}${each ? "[]" : "{}"}`);
      return;
    }
    const name = type.aliasSymbol?.name ?? type.symbol.name;
    const before = known.get(name === "Facts" ? "Box" : name);
    if (before !== undefined) {
      lines.add(`${path}${AS}${before}`);
      return;
    }
    if (name !== "__type") {
      known.set(name, path);
    }
    const fields = type.getProperties();
    const does = fields.find((one) => one.name === "do");
    // Each kind of change has fields of its own.
    for (const verb of does ? literalsOf(checker.getTypeOfSymbolAtLocation(does, roots)) : [""]) {
      for (const field of fields.filter((one) => one !== does)) {
        const own = [path, verb].filter(Boolean).join(" ");
        const next = [own, field.name].filter(Boolean).join(".");
        read(checker.getTypeOfSymbolAtLocation(field, roots), next);
      }
    }
  };
  open(checker.getTypeAtLocation(roots), "");
  return [...lines].sort();
}
const literalsOf = (type: ts.Type): readonly string[] =>
  (type.isUnion() ? type.types : [type]).flatMap((one) => (one.isStringLiteral() ? one.value : []));

/** Which of these lines stand in some data. The rest of them, nobody has said there. */
export function saidIn(lines: readonly string[], root: string, data: unknown): ReadonlySet<string> {
  const said = new Set<string>();
  const leads = new Map(
    lines.flatMap((line) => {
      const [from = "", to] = line.split(AS);
      return to === undefined ? [] : [[from, to] as const];
    }),
  );
  const read = (value: unknown, at: string): void => {
    const path = leads.get(at) ?? at;
    if (path !== at) {
      said.add(`${at}${AS}${path}`);
    }
    if (Array.isArray(value)) {
      value.forEach((one) => read(one, `${path}[]`));
    } else if (typeof value === "object" && value !== null) {
      const { do: verb, ...fields } = value as Readonly<Record<string, unknown>>;
      const own = typeof verb === "string" ? `${path} ${verb}` : path;
      for (const [name, one] of Object.entries(fields)) {
        const isKnown = lines.some((line) => line.startsWith(`${own}.${name}`));
        read(one, isKnown ? `${own}.${name}` : `${own}{}`);
      }
    } else {
      const [exact, any] = [`${path}: ${JSON.stringify(value)}`, `${path}: ${typeof value}`];
      said.add(lines.includes(exact) ? exact : any);
    }
  };
  read(data, root);
  return said;
}
