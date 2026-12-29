// Every name that an app can import, and through which door. The compiler says so, out of the parts in package.json. The list of
// them stands in docs/names.md, for people and for a test, because each of them is a promise.
import { readFileSync } from "node:fs";
import ts from "typescript";

export const PAGE = "docs/names.md";
/** What stands on that page between its fences. */
const LIST = /(?<=^```text\n)[\s\S]*?(?=^```$)/m;

/** What an app writes behind the name of the package, such as `/web/board`, and the file that stands there. */
export function doorsIn(manifest: string): readonly (readonly [door: string, file: string])[] {
  const { exports } = JSON.parse(readFileSync(manifest, "utf8")) as {
    exports: Record<string, string>;
  };
  return Object.entries(exports).flatMap(([path, file]) =>
    file.endsWith(".ts") ? [[path.slice(1), file] as const] : [],
  );
}

function kindOf(checker: ts.TypeChecker, name: ts.Symbol): string {
  const is = name.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(name) : name;
  if (is.flags & ts.SymbolFlags.Class) {
    return "class";
  }
  if (is.flags & ts.SymbolFlags.Value) {
    const isCalled = checker.getTypeOfSymbol(is).getCallSignatures().length > 0;
    return isCalled ? "function" : "value";
  }
  return "type";
}
/** All of them, in order. Each has a line of its own, and no line knows anything about its neighbors. */
export function namesNow(): readonly string[] {
  const doors = doorsIn("package.json");
  const { config } = ts.readConfigFile("tsconfig.json", (path) => ts.sys.readFile(path)) as {
    config: unknown;
  };
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ".");
  const files = doors.map(([, file]) => file);
  const program = ts.createProgram(files, options);
  const checker = program.getTypeChecker();
  const lines = doors.flatMap(([door, file]) => {
    const source = program.getSourceFile(file);
    const behind = source && checker.getSymbolAtLocation(source);
    return (behind ? checker.getExportsOfModule(behind) : []).map((name) =>
      [door.padEnd(11), name.name.padEnd(15), kindOf(checker, name)].join(" "),
    );
  });
  return inOrder(lines);
}
/** By the door, and then by the name. A capital counts as a small letter, so `Room` stands beside `rowsOf`. */
const inOrder = (lines: readonly string[]): readonly string[] =>
  lines
    .map((line) => [line.toLowerCase(), line] as const)
    .sort(([one], [other]) => (one < other ? -1 : 1))
    .map(([, line]) => line);

export const namesOn = (page: string): readonly string[] =>
  LIST.exec(page)?.[0].split("\n").filter(Boolean) ?? [];
/** The page with these names. */
export const withNames = (page: string, names: readonly string[]): string =>
  page.replace(LIST, () => names.map((name) => `${name}\n`).join(""));

/** What is different, line by line. A name with another door is gone at the one and new at the other. */
export function changesIn(known: readonly string[], now: readonly string[]): readonly string[] {
  const [came, went] = [
    now.filter((name) => !known.includes(name)),
    known.filter((name) => !now.includes(name)),
  ];
  const isOnlyMixed = came.length + went.length === 0 && known.join() !== now.join();
  return [
    ...came.map((name) => `new:  ${name}`),
    ...went.map((name) => `gone: ${name}`),
    ...(isOnlyMixed ? ["the same names, but not in their order"] : []),
  ];
}
