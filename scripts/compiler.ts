// TypeScript as an editor runs it, with one file in front of it. That file can be one that is only here: the
// compiler sees it beside the real ones.
import { resolve } from "node:path";
import ts from "typescript";

export interface Said {
  readonly line: number;
  readonly says: string;
}
/** Files that somebody read once. All compilers share them. */
const KNOWN = ts.createDocumentRegistry();
export class Compiler {
  readonly editor: ts.LanguageService;
  readonly file: string;
  /** What stands in that file. */
  code = "";
  private version = 0;
  constructor(file: string) {
    this.file = resolve(file);
    const read = (name: string): string | undefined =>
      name === this.file ? this.code : ts.sys.readFile(name);
    const { config } = ts.readConfigFile("tsconfig.shared.json", (name) =>
      ts.sys.readFile(name),
    ) as {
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
      getScriptVersion: (name) => (name === this.file ? String(this.version) : "0"),
      getScriptSnapshot: (name) => ts.ScriptSnapshot.fromString(read(name) ?? ""),
      getCurrentDirectory: () => resolve("."),
      getDefaultLibFileName: ts.getDefaultLibFilePath,
      fileExists: (name) => name === this.file || ts.sys.fileExists(name),
      readFile: read,
    };
    this.editor = ts.createLanguageService(host, KNOWN);
  }
  /** Puts another text into the file. */
  open(code: string): void {
    this.code = code;
    this.version += 1;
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
