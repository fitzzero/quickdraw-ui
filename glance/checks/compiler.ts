// The drawing as typed code: does TypeScript take what we write, and refuse what's wrong?
import { join } from "node:path";
import ts from "typescript";
import { load } from "../calls";
import { read } from "../parse";
import { equal, Wrong } from "../tree";
import { write } from "../typed";
import { everything } from "./questions";
import type { Found } from "./shared";

const HOME = join(import.meta.dirname, "..");

const WORDS =
  "box, button, column, database, drawing, external, field, files, job, link, model, picture, " +
  "queue, row, same, screen, service, text, title, toggle";
/** The lines before the first box of a mistake. */
const ABOVE = `import { ${WORDS} } from "./draw";\n\nexport default drawing({\n`;

interface Mistake {
  readonly boxes: string;
  /** The line it's in, counted from the first box. */
  readonly line: number;
  /** Whether the compiler can't see it: an address, or a fact that is there twice. */
  readonly hidden?: true;
}

const MISTAKES: readonly Mistake[] = [
  { boxes: "Save: button.acent,", line: 1 },
  { boxes: "Save: buton,", line: 1 },
  { boxes: "List: column.scrols({ Hint: text }),", line: 1 },
  { boxes: "Main: box({ Hint: text }),", line: 1 },
  { boxes: "Bar: row,\nMain: box.rest({\n  Hint: text,\n}),", line: 2 },
  { boxes: "List: box.scrolls.states({ empty: { Hint: text } }),", line: 1 },
  { boxes: "Server: service({ Users: service }),", line: 1 },
  { boxes: "Bar: row.column({ Save: button }),", line: 1 },
  { boxes: "Bar: column.row({ Save: button }),", line: 1 },
  { boxes: "Home: screen.column({ Save: button }),", line: 1 },
  { boxes: "Bar: row({ Save: button }),\nSide: same('Bar')({ Save: button }),", line: 2 },
  { boxes: "Bar: row,\nSide: same('Bar').row,", line: 2 },
  { boxes: "Main: column({ Hint: text }).rest,", line: 1 },
  { boxes: "Bar: row,\nHead: row.high('56')({ Save: button }),", line: 2 },
  { boxes: "Head: row.high({ Save: button }),", line: 1 },
  { boxes: "Main: column({\n  Hint: text,\n  Hint: text,\n}),", line: 3 },
  { boxes: "Ask: box.at('midle'),", line: 1 },
  { boxes: "Map: screen.turned('left', 30),", line: 1 },
  { boxes: "Map: screen.turned(30, 'up'),", line: 1 },
  { boxes: "Map: screen.turned(30),", line: 1 },
  { boxes: "Save: 5,", line: 1 },
  { boxes: "Save: button(40),", line: 1 },
  { boxes: "Save: button(),", line: 1 },
  { boxes: "Save: button('Save')('Quit'),", line: 1 },
  { boxes: "Save: button.wide(40)('Save'),", line: 1 },
  { boxes: "Save: button.says('Save'),", line: 1 },
  { boxes: "Save: box('Save'),", line: 1 },
  { boxes: "Save: button,\nQuit: button(,\nBack: button,", line: 2 },
  { boxes: "Save: button.wide,", line: 1 },
  { boxes: "Save: button.wide(40, 50),", line: 1 },
  { boxes: "Save: button.rest(),", line: 1 },
  { boxes: "List: column.states({ empty: text }),", line: 1 },
  { boxes: "Save: pick(button),", line: 1 },
  { boxes: "Save: button,\n...others,", line: 2 },
  { boxes: "Save: button,\nAsk: box.over('Nowhere'),", line: 2, hidden: true },
  { boxes: "Save: button('Save')\n  .wide(40)\n  .to('Nowhere', 'opens'),", line: 3, hidden: true },
  { boxes: "Side: same('Nowhere'),", line: 1, hidden: true },
  { boxes: "Save: button.wide(40).wide(50),", line: 1, hidden: true },
  {
    boxes: "List: column.states({ empty: { Hint: text.onlyIn('late') } }),",
    line: 1,
    hidden: true,
  },
  { boxes: "'A.B': button,", line: 1, hidden: true },
];

/** What the compiler says about texts that nobody has saved: the first line it stumbles over. */
function compile(texts: ReadonlyMap<string, string>): Map<string, { line: number; why: string }> {
  const files = new Map(
    [...texts].map(([name, text]) => [join(HOME, `${name}.ts`), { name, text }]),
  );
  const options: ts.CompilerOptions = {
    ...{ noEmit: true, strict: true, noUncheckedIndexedAccess: true, types: [] },
    ...{ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, lib: ["lib.es2022.d.ts"] },
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  };
  const real = ts.createCompilerHost(options, true);
  const program = ts.createProgram([...files.keys()], options, {
    ...real,
    fileExists: (path) => files.has(path) || real.fileExists(path),
    readFile: (path) => files.get(path)?.text ?? real.readFile(path),
    getSourceFile: (path, target) => {
      const own = files.get(path);
      return own
        ? ts.createSourceFile(path, own.text, target, true)
        : real.getSourceFile(path, target);
    },
  });
  const found = new Map<string, { line: number; why: string }>();
  for (const { file, start = 0, messageText } of ts.getPreEmitDiagnostics(program)) {
    const name = (file && files.get(file.fileName)?.name) ?? "the types";
    const line = (file?.getLineAndCharacterOfPosition(start).line ?? 0) + 1;
    if (line < (found.get(name)?.line ?? Number.POSITIVE_INFINITY)) {
      found.set(name, { line, why: ts.flattenDiagnosticMessageText(messageText, " ") });
    }
  }
  return found;
}

/** The compiler takes every drawing, and one that uses every word there is. */
export function compiled(): Found {
  const drawings = new Map([...load(), ["everything", everything()]]);
  const texts = new Map([...drawings].map(([name, drawing]) => [name, write(drawing)]));
  const found = compile(texts);
  const other = [...drawings].filter(
    ([name, drawing]) => !found.has(name) && !equal(read(texts.get(name) ?? ""), drawing),
  );
  return {
    said: `TypeScript takes ${texts.size} drawings as typed code, one of them with every word`,
    wrong: [
      ...[...found].map(([name, { line, why }]) => `${name}, line ${line}: ${why}`),
      ...other.map(([name]) => `${name} comes back as another drawing`),
    ],
  };
}

/** Every mistake is an error in its line: for the compiler, or else for the reader. */
export function typedMistakes(): Found {
  const above = ABOVE.split("\n").length - 1;
  const texts = MISTAKES.map(({ boxes }) => {
    const rows = boxes.replaceAll("'", '"').split("\n");
    return `${ABOVE}${rows.map((row) => `  ${row}`).join("\n")}\n});\n`;
  });
  const found = compile(new Map(texts.map((text, index) => [`mistake-${index}`, text])));
  const wrong = MISTAKES.flatMap(({ boxes, line, hidden }, index) => {
    const compiler = found.get(`mistake-${index}`);
    let reader: Wrong | undefined;
    try {
      read(texts[index] ?? "");
    } catch (error) {
      reader = error instanceof Wrong ? error : undefined;
    }
    const seen = hidden ? compiler === undefined : compiler?.line === above + line;
    return [
      ...(seen
        ? []
        : [`the compiler says ${compiler?.why ?? "nothing"} (${compiler?.line}) to ${boxes}`]),
      ...(reader?.line === above + line
        ? []
        : [`the reader says ${reader?.message ?? "nothing"} to ${boxes}`]),
    ];
  });
  const hidden = MISTAKES.filter((one) => one.hidden).length;
  return {
    said: `${MISTAKES.length} mistakes in typed code: the reader sees all, the compiler all but ${hidden}`,
    wrong,
  };
}
