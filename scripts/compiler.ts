// TypeScript as an editor runs it, with one file in front of it. That file can be one that is only here: the
// compiler sees it beside the real ones.
import { dirname, resolve } from "node:path";
import ts from "typescript";

export interface Said {
  readonly line: number;
  readonly says: string;
}
/** Files that somebody read once. All compilers share them. */
const KNOWN = ts.createDocumentRegistry();
/** Counts the texts of all compilers together. With the same number, a second one would get the text of the first. */
let texts = 0;
export class Compiler {
  readonly editor: ts.LanguageService;
  readonly file: string;
  /** What stands in that file. */
  code = "";
  private version = 0;
  /**
   * The shared files know no browser, and neither does what it reads. A page of an app takes `tsconfig.json`. `beside` are other
   * files that are only here, by their paths.
   */
  constructor(
    file: string,
    settings = "tsconfig.shared.json",
    beside: Readonly<Record<string, string>> = {},
  ) {
    this.file = resolve(file);
    const others = new Map(Object.entries(beside).map(([path, code]) => [resolve(path), code]));
    const dirs = new Set<string>();
    for (const path of others.keys()) {
      for (let dir = dirname(path); !dirs.has(dir); dir = dirname(dir)) {
        dirs.add(dir);
      }
    }
    // A file with the same path can really be there, and all compilers share what they have read.
    const own = `only here ${++texts}`;
    const read = (name: string): string | undefined =>
      name === this.file ? this.code : (others.get(name) ?? ts.sys.readFile(name));
    const { config } = ts.readConfigFile(settings, (name) => ts.sys.readFile(name)) as {
      config: unknown;
    };
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, resolve("."));
    const host: ts.LanguageServiceHost = {
      getCompilationSettings: () => ({
        ...options,
        noUnusedLocals: false,
        noUnusedParameters: false,
      }),
      getScriptFileNames: () => [this.file],
      getScriptVersion: (name) =>
        name === this.file ? String(this.version) : others.has(name) ? own : "0",
      getScriptSnapshot: (name) => ts.ScriptSnapshot.fromString(read(name) ?? ""),
      getCurrentDirectory: () => resolve("."),
      getDefaultLibFileName: ts.getDefaultLibFilePath,
      fileExists: (name) => name === this.file || others.has(name) || ts.sys.fileExists(name),
      directoryExists: (name) => dirs.has(resolve(name)) || ts.sys.directoryExists(name),
      readFile: read,
    };
    this.editor = ts.createLanguageService(host, KNOWN);
  }
  /** Puts another text into the file. */
  open(code: string): void {
    this.code = code;
    this.version = ++texts;
  }
  /** What the compiler says about it, each time with its line. */
  check(code: string): readonly Said[] {
    this.open(code);
    const { editor, file } = this;
    const all = [...editor.getSyntacticDiagnostics(file), ...editor.getSemanticDiagnostics(file)];
    return all.map(({ start = 0, messageText }) => ({
      line: code.slice(0, start).split("\n").length,
      says: ts.flattenDiagnosticMessageText(messageText, "\n"),
    }));
  }
}
